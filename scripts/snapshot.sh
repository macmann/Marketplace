#!/usr/bin/env bash
# Run on a protected backup host with local Docker access to PostgreSQL.
set -Eeuo pipefail
umask 077
trap 'echo "snapshot failed at line $LINENO" >&2' ERR
: "${PG_CONTAINER:?}" "${BACKUP_KEY_FILE:?}" "${BACKUP_DIR:?}"
[[ $BACKUP_DIR = /* && $BACKUP_KEY_FILE = /* && -s $BACKUP_KEY_FILE && $(stat -c %a "$BACKUP_KEY_FILE") =~ ^[46]00$ ]]
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
db(){ docker exec -i "$PG_CONTAINER" "$1" -U "${PGUSER:-postgres}" "${@:2}"; }
crypt(){ gpg --batch --pinentry-mode loopback --passphrase-file "$BACKUP_KEY_FILE" "$@"; }
inventory(){
 db psql -XAt -v ON_ERROR_STOP=1 -d "$1" <<'SQL'
SELECT 'owners',store_id,user_id FROM store_memberships WHERE role='OWNER' AND status='ACTIVE' ORDER BY store_id,user_id;
SELECT 'apps',identifier,store_id FROM mobile_applications ORDER BY id;
SELECT 'stores',slug,status,brand_revision FROM stores ORDER BY id;
SELECT 'media',id,store_id FROM shop_media ORDER BY id;
SELECT 'orders',id,md5(snapshot::text) FROM shop_orders ORDER BY id;
SELECT 'evidence',id,md5(content) FROM order_images ORDER BY id;
SELECT 'inventory',id,stock,available FROM shop_balance ORDER BY id;
SELECT 'ledger',count(*) FROM shop_movements;
SELECT 'reports',store_id,sum(amount) FROM business_collections GROUP BY store_id ORDER BY store_id;
SELECT 'builds',id,status,digest FROM android_builds ORDER BY id;
SELECT 'artifacts',object_key,digest,bytes FROM android_artifacts WHERE deleted IS NULL ORDER BY object_key;
SQL
}
case "${1:-}" in
 dry-run|backup)
 : "${PGDATABASE:?}" "${UPLOAD_DIR:?}"
 [[ -d $UPLOAD_DIR && $UPLOAD_DIR = /* && $UPLOAD_DIR != / ]]
 inventory "$PGDATABASE" >"$tmp/inventory"
 if [[ $1 = dry-run ]];then wc -l <"$tmp/inventory";exit;fi
 days=${BACKUP_DAYS:-14}
 [[ $days =~ ^[1-9][0-9]{0,3}$ ]]
 mkdir -p "$BACKUP_DIR" "$tmp/media"
 exec 9>"$BACKUP_DIR/.lock"
 flock -n 9
 db pg_dump -Fc --no-owner --no-acl "$PGDATABASE" >"$tmp/database.dump"
 find "$UPLOAD_DIR" -maxdepth 1 -type f -regextype posix-extended -regex '.*/(shop-)?[a-f0-9-]{36}\.(mp4|source|([a-z]+\.)?webp)' -exec cp -t "$tmp/media" -- {} +
 inventory "$PGDATABASE" >"$tmp/post"
 cmp "$tmp/inventory" "$tmp/post"
 : >"$tmp/objects"
 if [[ -n ${BACKUP_OBJECT_MANIFEST:-} ]];then
   [[ -s $BACKUP_OBJECT_MANIFEST ]]
   cp -- "$BACKUP_OBJECT_MANIFEST" "$tmp/objects"
 fi
 (cd "$tmp";sha256sum database.dump inventory objects >checksums;find media -type f -exec sha256sum {} + >>checksums)
 file="$BACKUP_DIR/zaysine-$(date -u +%Y%m%dT%H%M%SZ).gpg"
 tar -C "$tmp" -cf - database.dump inventory objects media checksums | crypt --symmetric --cipher-algo AES256 -o "$file.partial"
 crypt --decrypt "$file.partial" | tar -tf - >/dev/null
 [[ ! -e $file ]]
 mv -n "$file.partial" "$file"
 [[ ! -e $file.partial ]]
 db psql -X -v ON_ERROR_STOP=1 -d "$PGDATABASE" -c "INSERT INTO service_heartbeats(name,last_seen) VALUES('backup',now()) ON CONFLICT(name) DO UPDATE SET last_seen=now()" >/dev/null
 find "$BACKUP_DIR" -maxdepth 1 -type f -name 'zaysine-????????T??????Z.gpg' -mtime "+$days" -delete
 echo "$file";;
 verify|restore)
 crypt --decrypt "${2:?archive}" | tar --no-same-owner -C "$tmp" -xf -
 (cd "$tmp";sha256sum --quiet -c checksums)
 db pg_restore -l <"$tmp/database.dump" >/dev/null
 if [[ $1 = restore ]];then
 [[ $(docker inspect -f '{{.HostConfig.NetworkMode}}' "$PG_CONTAINER") = none ]]
 [[ $(docker inspect -f '{{index .Config.Labels "zaysine.restore"}}' "$PG_CONTAINER") = isolated ]]
 target="restore_$(date +%s)"
 db createdb "$target"
 db pg_restore -e -1 --no-owner --no-acl -d "$target" <"$tmp/database.dump"
 inventory "$target" >"$tmp/restored"
 cmp "$tmp/inventory" "$tmp/restored"
 mkdir "$BACKUP_DIR/$target"
 cp -r "$tmp/media" "$tmp/objects" "$BACKUP_DIR/$target/"
 echo "$target verified"
 fi;;
 *) echo "Use dry-run, backup, verify ARCHIVE or restore ARCHIVE" >&2;exit 2;;
esac
