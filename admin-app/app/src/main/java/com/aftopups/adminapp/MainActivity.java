package com.aftopups.adminapp;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import java.util.*;

public class MainActivity extends Activity {
    static final String ADMIN_URL = "https://www.aftopups.com/admin.html";
    static final int FILE_PICKER = 4101;
    WebView web;
    View loading;
    ValueCallback<Uri[]> fileCallback;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        buildUi();
        requestNotificationPermission();
        loadAdmin();
    }

    void buildUi() {
        LinearLayout root = new LinearLayout(this); root.setOrientation(LinearLayout.VERTICAL); root.setBackgroundColor(0xFF080808);
        LinearLayout bar = new LinearLayout(this); bar.setGravity(Gravity.CENTER_VERTICAL); bar.setPadding(18, 8, 8, 8); bar.setBackgroundColor(0xFF0E0D0B);
        TextView title = new TextView(this); title.setText("AF TOP-UPS  •  ADMIN"); title.setTextColor(0xFFF6BD25); title.setTextSize(16); title.setTypeface(null, 1);
        bar.addView(title, new LinearLayout.LayoutParams(0, 50, 1));
        Button settings = new Button(this); settings.setText("⚙"); settings.setTextSize(20); settings.setTextColor(0xFFF6BD25); settings.setBackgroundColor(0x00000000);
        settings.setOnClickListener(v -> startActivity(new Intent(this, NotificationSettingsActivity.class)));
        bar.addView(settings, new LinearLayout.LayoutParams(58, 50));
        root.addView(bar);

        FrameLayout frame = new FrameLayout(this);
        web = new WebView(this); configureWebView(); frame.addView(web, new FrameLayout.LayoutParams(-1,-1));
        ProgressBar progress = new ProgressBar(this); FrameLayout.LayoutParams pp = new FrameLayout.LayoutParams(42,42,Gravity.CENTER); frame.addView(progress,pp); loading=progress;
        root.addView(frame, new LinearLayout.LayoutParams(-1,0,1));
        setContentView(root);
    }

    void configureWebView() {
        WebSettings s=web.getSettings(); s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false); s.setAllowContentAccess(true); s.setSupportZoom(false); s.setBuiltInZoomControls(false); s.setDisplayZoomControls(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT); s.setMediaPlaybackRequiresUserGesture(true); if(Build.VERSION.SDK_INT>=26) s.setSafeBrowsingEnabled(true);
        CookieManager.getInstance().setAcceptCookie(true); CookieManager.getInstance().setAcceptThirdPartyCookies(web,true);
        web.addJavascriptInterface(new NativeBridge(this),"AndroidAdmin");
        web.setWebChromeClient(new WebChromeClient(){
            @Override public void onProgressChanged(WebView v,int p){ if(loading!=null) loading.setVisibility(p>=90?View.GONE:View.VISIBLE); }
            @Override public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> cb,FileChooserParams params){
                if(fileCallback!=null)fileCallback.onReceiveValue(null); fileCallback=cb;
                try{ Intent i=params.createIntent(); startActivityForResult(i,FILE_PICKER); return true; }catch(Exception e){ fileCallback=null; return false; }
            }
            @Override public void onPermissionRequest(PermissionRequest request){
                String[] resources=request.getResources(); ArrayList<String> ok=new ArrayList<>();
                for(String r:resources) if(PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r) && Build.VERSION.SDK_INT>=23 && checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED) ok.add(r);
                if(!ok.isEmpty())request.grant(ok.toArray(new String[0])); else request.deny();
            }
        });
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){
                Uri u=r.getUrl(); if("https".equalsIgnoreCase(u.getScheme()) && ("www.aftopups.com".equalsIgnoreCase(u.getHost())||"aftopups.com".equalsIgnoreCase(u.getHost()))) return false;
                try{startActivity(new Intent(Intent.ACTION_VIEW,u));}catch(Exception ignored){} return true;
            }
            @Override public void onReceivedError(WebView v,WebResourceRequest r,WebResourceError e){ if(r.isForMainFrame()) showRetry(); }
        });
        web.setDownloadListener((url,userAgent,contentDisposition,mimeType,contentLength)->{
            try{Intent i=new Intent(Intent.ACTION_VIEW,Uri.parse(url));startActivity(i);}catch(Exception ignored){}
        });
    }

    void loadAdmin(){
        if(web!=null){ hideRetry(); web.loadUrl(ADMIN_URL); }
    }
    void showRetry(){
        if(web==null)return; final TextView t=new TextView(this); t.setText("Internet connection issue\n\nTap to retry"); t.setTextColor(0xFFF6BD25); t.setTextSize(17); t.setGravity(Gravity.CENTER); t.setBackgroundColor(0xFF080808); t.setOnClickListener(v->loadAdmin());
        ((ViewGroup)web.getParent()).addView(t,new FrameLayout.LayoutParams(-1,-1)); web.setTag(t);
    }
    void hideRetry(){ if(web!=null&&web.getTag() instanceof View){((View)web.getTag()).setVisibility(View.GONE);web.setTag(null);} }

    void requestNotificationPermission(){ if(Build.VERSION.SDK_INT>=33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED) requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},5001); }
    @Override protected void onActivityResult(int req,int result,Intent data){super.onActivityResult(req,result,data);if(req==FILE_PICKER&&fileCallback!=null){Uri[] r=null;if(result==RESULT_OK&&data!=null){Uri u=data.getData();if(u!=null)r=new Uri[]{u};else if(data.getClipData()!=null){int n=data.getClipData().getItemCount();r=new Uri[n];for(int i=0;i<n;i++)r[i]=data.getClipData().getItemAt(i).getUri();}}fileCallback.onReceiveValue(r);fileCallback=null;}}
    @Override public void onBackPressed(){if(web!=null&&web.canGoBack())web.goBack();else super.onBackPressed();}

    public static class NativeBridge {
        final Context c; NativeBridge(Context c){this.c=c;}
        @JavascriptInterface public void notifyOrder(String order,String title,String body){ NotificationHelper.show(c,order,title,body); }
        @JavascriptInterface public void openNotificationSettings(){ c.startActivity(new Intent(c,NotificationSettingsActivity.class)); }
    }
}
