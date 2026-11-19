package in.rupantar.app;

import android.Manifest;
import android.content.Intent;
import android.os.Build;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/** Starts the background upload and reports its progress to the web page */
@CapacitorPlugin(
    name = "Uploads",
    permissions = { @Permission(strings = { Manifest.permission.POST_NOTIFICATIONS }, alias = "notifications") }
)
public class UploadsPlugin extends Plugin {

    @Override
    public void load() {
        UploadService.listener = this;
    }

    @PluginMethod
    public void start(PluginCall call) {
        if ("uploading".equals(UploadService.state)) {
            call.reject("Another video is still uploading.");
            return;
        }
        // Ask once for notifications so the progress shows; the upload works either way
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "afterPermission");
            return;
        }
        begin(call);
    }

    @PermissionCallback
    private void afterPermission(PluginCall call) {
        begin(call);
    }

    private void begin(PluginCall call) {
        String[] keys = { "uri", "url", "contentType", "startUrl", "projectId" };
        Intent i = new Intent(getContext(), UploadService.class);
        for (String k : keys) {
            String v = call.getString(k);
            if (v == null) {
                call.reject("Missing " + k);
                return;
            }
            i.putExtra(k, v);
        }
        i.putExtra("title", call.getString("title", "Your video"));
        UploadService.state = "idle";
        ContextCompat.startForegroundService(getContext(), i);
        call.resolve();
    }

    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(snapshot());
    }

    void publish() {
        notifyListeners("upload", snapshot());
    }

    private JSObject snapshot() {
        JSObject o = new JSObject();
        o.put("projectId", UploadService.projectId);
        o.put("state", UploadService.state);
        o.put("percent", UploadService.percent);
        o.put("error", UploadService.error);
        return o;
    }
}
