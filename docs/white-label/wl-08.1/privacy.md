# Privacy and retention

Users must confirm processing rights in the web interface or consent during Telegram pairing. The UI warns against customer details. Review captions before upload. The OpenAI adapter removes common phone numbers, emails and URLs from outbound text. Arbitrary names, addresses, text printed on images and speech may still contain personal information. Redaction is incomplete. Use approved processing agreements and minimize source content.

Credentials are sealed separately with AES-256-GCM, random 12-byte nonces and field-specific authenticated data. The 32-byte deployment key is external. Restrict key access to trusted web and worker processes and back it up separately. A key change requires planned re-encryption or fresh credential entry. Protect database backups, private objects and logs. Job captions and corrections are access-controlled database values, not individually encrypted fields.

Session, exact origin, membership and actor checks protect imports. A public application token grants no access. Imported content cannot issue tool calls or write public state directly. The ordinary catalogue validates a private save and publication requires review. Review source-derived claims before enabling any public channel.

Jobs expire after 30 days. The enabled worker removes expired jobs, dependent draft links, reply mappings and old Telegram events. Deleting the source removes job data and leaves catalogue products intact. Pairing links expire after ten minutes. Unlink chats independently. Usage and audit records have separate operational retention. No full transcript is deliberately persisted, though short evidence quotes may contain excerpts.

An import reference prevents the development media sweep from removing an active asset. The sweep also protects draft, published and archived products and collection covers. Production object cleanup, storage lifecycle and audit retention require an approved policy. Do not send request bodies, tokens, file links, private prompts or provider exceptions to logging systems.
