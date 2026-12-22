package in.rupantar.app;

import android.content.Context;
import android.util.Log;

import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;

import org.junit.Test;
import org.junit.runner.RunWith;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.InputStream;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

/** Films the pages in androidTest/assets on a real Android and leaves the frames for looking at (see .github/workflows/film-test.yml). */
@RunWith(AndroidJUnit4.class)
public class FilmTest {
    @Test
    public void films() throws Exception {
        Context app = InstrumentationRegistry.getInstrumentation().getTargetContext();
        Context test = InstrumentationRegistry.getInstrumentation().getContext();
        File out = new File(app.getExternalFilesDir(null), "film");
        try (ActivityScenario<MainActivity> s = ActivityScenario.launch(MainActivity.class)) {
            Thread.sleep(4000);
            for (String name : test.getAssets().list("")) {
                if (!name.endsWith(".html")) continue;
                InputStream in = test.getAssets().open(name);
                ByteArrayOutputStream b = new ByteArrayOutputStream();
                byte[] buf = new byte[65536];
                for (int n; (n = in.read(buf)) > 0; ) b.write(buf, 0, n);
                String html = b.toString("UTF-8");
                long ms = Long.parseLong(html.replaceAll("(?s).*data-test-ms=\"(\\d+)\".*", "$1"));
                File dir = new File(out, name.replace(".html", ""));
                CountDownLatch latch = new CountDownLatch(1);
                String[] error = {null};
                int[] count = {0};
                PremiumRenderer[] r = {null};
                long t0 = System.currentTimeMillis();
                s.onActivity(a -> {
                    r[0] = new PremiumRenderer(a);
                    r[0].render("https://rupantar.vercel.app", html, ms, dir, null, (i, total) -> { }, (n, e) -> { count[0] = n; error[0] = e; latch.countDown(); });
                });
                boolean ended = latch.await(10, TimeUnit.MINUTES);
                long took = System.currentTimeMillis() - t0;
                Log.i("FilmTest", name + " " + r[0].how() + " frames=" + count[0] + " took=" + took + "ms perFrame=" + (took / Math.max(1, count[0])) + " error=" + error[0] + " ended=" + ended);
                assertNull(name, error[0]);
                assertEquals(name, (int) Math.ceil(ms / 1000.0 * PremiumRenderer.FPS), count[0]);
            }
        }
    }
}
