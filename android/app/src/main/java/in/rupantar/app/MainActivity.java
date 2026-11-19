package in.rupantar.app;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

import java.io.File;
import java.io.FileWriter;
import java.io.PrintWriter;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // If the app crashes, keep the error so the next launch can send it to Rupantar's server
        final Thread.UncaughtExceptionHandler previous = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((thread, error) -> {
            try (PrintWriter w = new PrintWriter(new FileWriter(new File(getFilesDir(), "last-crash.txt")))) {
                w.println("thread: " + thread.getName());
                error.printStackTrace(w);
            } catch (Exception ignored) { }
            if (previous != null) previous.uncaughtException(thread, error);
        });
        registerPlugin(ClipsPlugin.class);
        registerPlugin(UploadsPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
