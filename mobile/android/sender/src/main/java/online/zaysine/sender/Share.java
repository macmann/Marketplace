package online.zaysine.sender;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import java.io.*;
import java.util.ArrayList;

// Disposable sender only. The caller cannot supply a path, target or arbitrary stream.
public final class Share extends Activity {
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        String mode = getIntent().getStringExtra("sample");
        boolean album = "album".equals(mode), video = "video".equals(mode);
        Intent share = new Intent(album ? Intent.ACTION_SEND_MULTIPLE : Intent.ACTION_SEND);
        share.setPackage("online.zaysine.merchant.debug");
        share.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        share.setType(video ? "video/mp4" : "document".equals(mode) ? "application/octet-stream" : "image/webp");
        share.putExtra(Intent.EXTRA_TEXT, "Korea Design အသစ်လေးရောက်ပါပြီ\n၃၅၀၀၀ ကျပ်\nBlack White Pink\nS M L XL");
        File dir = new File(getCacheDir(), "samples");
        dir.mkdirs();
        ArrayList<Uri> uris = new ArrayList<>();
        for (int i = 0; i < (album ? 2 : 1); i++) {
            String name = video ? "sample.mp4" : "shop" + (3 + i) + ".webp";
            // Android grants can last for the receiving activity stack. Never reuse
            // an earlier positive case's URI for the missing-permission case.
            String target = "denied".equals(mode) ? "private.webp" : name;
            File file = new File(dir, target);
            try (InputStream in = getAssets().open(name); FileOutputStream out = new FileOutputStream(file)) {
                byte[] buf = new byte[16384];
                for (int n; (n = in.read(buf)) >= 0;) out.write(buf, 0, n);
                if ("invalid".equals(mode)) out.getChannel().truncate(3);
                if ("large".equals(mode)) { out.getChannel().position(25L << 20); out.write(0); }
            } catch (IOException e) { throw new IllegalStateException(e); }
            uris.add(Uri.parse("content://" + getPackageName() + ".files/" + target));
        }
        ClipData clip = ClipData.newRawUri("Fixture", uris.get(0));
        if (album) {
            clip.addItem(new ClipData.Item(uris.get(1)));
            share.putParcelableArrayListExtra(Intent.EXTRA_STREAM, uris);
        } else share.putExtra(Intent.EXTRA_STREAM, uris.get(0));
        share.setClipData(clip);
        if ("denied".equals(mode)) {
            revokeUriPermission(uris.get(0), Intent.FLAG_GRANT_READ_URI_PERMISSION);
        } else {
            share.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        }
        startActivity(share);
        finish();
    }
}
