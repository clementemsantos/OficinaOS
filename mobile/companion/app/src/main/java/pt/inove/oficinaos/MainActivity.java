package pt.inove.oficinaos;

import android.Manifest;
import android.app.Activity;
import android.app.role.RoleManager;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.webkit.CookieManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import java.lang.ref.WeakReference;
import java.util.ArrayList;

public final class MainActivity extends Activity {
    private static WeakReference<MainActivity> current = new WeakReference<>(null);
    private WebView web;
    private String base;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        current = new WeakReference<>(this);
        base = getSharedPreferences("connection", MODE_PRIVATE).getString("base", "");
        if (ServerAddress.normalize(base) != null) showWeb(getIntent().getStringExtra("phone"));
        else showSetup();
    }

    private void showSetup() {
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setPadding(24, 40, 24, 24);
        TextView title = new TextView(this);
        title.setText(R.string.ui_0);
        layout.addView(title);
        EditText url = new EditText(this);
        url.setSingleLine(true);
        url.setHint(R.string.ui_1);
        url.setText(base);
        layout.addView(url);
        Button connect = new Button(this);
        connect.setText(R.string.ui_2);
        connect.setOnClickListener(v -> {
            String normalized = ServerAddress.normalize(url.getText().toString());
            if (normalized == null) {
                Toast.makeText(this, "Use HTTPS ou um endereço da rede local/Tailscale, sem caminho adicional.", Toast.LENGTH_LONG).show();
                return;
            }
            base = normalized;
            getSharedPreferences("connection", MODE_PRIVATE).edit().putString("base", base).apply();
            showWeb(getIntent().getStringExtra("phone"));
        });
        layout.addView(connect);
        Button caller = new Button(this);
        caller.setText(R.string.ui_3);
        caller.setOnClickListener(v -> requestCallerRole());
        layout.addView(caller);
        TextView explanation = new TextView(this);
        explanation.setText(R.string.ui_4);
        layout.addView(explanation);
        Button sms = new Button(this);
        sms.setText(R.string.ui_5);
        sms.setOnClickListener(v -> startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://docs.sms-gate.app/installation/"))));
        layout.addView(sms);
        setContentView(layout);
    }

    private void requestCallerRole() {
        RoleManager roles = getSystemService(RoleManager.class);
        if (roles != null && roles.isRoleAvailable(RoleManager.ROLE_CALL_SCREENING) && !roles.isRoleHeld(RoleManager.ROLE_CALL_SCREENING)) {
            startActivityForResult(roles.createRequestRoleIntent(RoleManager.ROLE_CALL_SCREENING), 11);
        } else { requestPhonePermissions(); }
    }
    private void requestPhonePermissions() {
        ArrayList<String> permissions = new ArrayList<>();
        permissions.add(Manifest.permission.READ_CONTACTS);
        if (Build.VERSION.SDK_INT >= 33) permissions.add(Manifest.permission.POST_NOTIFICATIONS);
        requestPermissions(permissions.toArray(new String[0]), 10);
    }
    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == 11 && resultCode == RESULT_OK) requestPhonePermissions();
    }

    private void showWeb(String phone) {
        if (web != null) web.destroy();
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(ServerAddress.normalize(base) != null);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String target = request.getUrl().toString();
                if (target.startsWith(base + "/") || target.equals(base)) return false;
                if (request.isForMainFrame() && (target.startsWith("https://") || target.startsWith("tel:"))) startActivity(new Intent(Intent.ACTION_VIEW, request.getUrl()));
                return true;
            }
        });
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        Button settings = new Button(this);
        settings.setText(R.string.ui_6);
        settings.setOnClickListener(v -> showSetup());
        layout.addView(settings);
        layout.addView(web, new LinearLayout.LayoutParams(-1, 0, 1));
        setContentView(layout);
        web.loadUrl(base + "/phone" + (phone == null ? "" : "?phone=" + Uri.encode(phone)));
    }

    static boolean showIncomingIfVisible(String phone) {
        MainActivity activity = current.get();
        if (activity == null || !activity.hasWindowFocus() || activity.web == null) return false;
        activity.runOnUiThread(() -> activity.web.loadUrl(activity.base + "/phone?phone=" + Uri.encode(phone)));
        return true;
    }
    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent); setIntent(intent);
        if (!base.isEmpty()) showWeb(intent.getStringExtra("phone"));
    }
    @Override protected void onDestroy() {
        if (web != null) web.destroy();
        if (current.get() == this) current.clear();
        super.onDestroy();
    }
}
