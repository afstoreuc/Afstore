set -eu
BT=$(find "$ANDROID_HOME/build-tools" -mindepth 1 -maxdepth 1 -type d | sort -V | tail -1)
JAR="$ANDROID_HOME/platforms/android-35/android.jar"
test -f "$JAR" || sdkmanager 'platforms;android-35'
mkdir -p classes dex
cat > AndroidManifest.xml <<'EOF'
<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="com.aftopups.review" android:versionCode="1" android:versionName="1.0">
 <uses-permission android:name="android.permission.INTERNET"/>
 <application android:allowBackup="false" android:usesCleartextTraffic="false" android:label="AF Payment Helper" android:theme="@android:style/Theme.Material.Light.NoActionBar">
 <activity android:name=".Helper" android:exported="true"><intent-filter><action android:name="android.intent.action.MAIN"/><category android:name="android.intent.category.LAUNCHER"/></intent-filter></activity>
 <service android:name=".Helper$Listener" android:exported="false" android:permission="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE"><intent-filter><action android:name="android.service.notification.NotificationListenerService"/></intent-filter></service>
 </application>
</manifest>
EOF
cat >Helper.java <<'EOF'
package com.aftopups.review;
import android.app.*;
import android.content.*;
import android.os.*;
import android.service.notification.*;
import android.widget.*;
import android.view.*;
import android.provider.Settings;
import java.util.*;
import java.util.regex.*;
import java.util.concurrent.*;
import org.json.*;
import java.net.*;
import java.io.*;

public class Helper extends Activity {
 static SharedPreferences prefs(Context c){return c.getSharedPreferences("af",0);}
 public void onCreate(Bundle b){
  super.onCreate(b);
  LinearLayout v=new LinearLayout(this);v.setOrientation(1);v.setPadding(48,85,48,36);
  ScrollView sv=new ScrollView(this);sv.addView(v);setContentView(sv);
  TextView h=new TextView(this);h.setText("AF TOP-UPS\nPayment alerts");h.setTextSize(27);v.addView(h);
  TextView d=new TextView(this);d.setText("\nPair in Admin → Suppliers → Payment review. Notification access allows Android to share notifications with this app. It filters supported incoming payments locally, then sends only the provider, channel, amount and transaction ID to AF TOP-UPS. No OTP, inbox, sender name or balance is uploaded. Unsent records expire after 6 hours.\n");v.addView(d);
  EditText e=new EditText(this);e.setHint("Private pairing code");e.setInputType(129);v.addView(e);
  TextView state=new TextView(this);state.setTextSize(17);
  SharedPreferences p=prefs(this);
  Button pair=new Button(this);pair.setText("Save code & open notification access");v.addView(pair);
  pair.setOnClickListener(x->{String k=e.getText().toString().trim();if(k.matches("[a-f0-9]{32}")){p.edit().clear().putString("key",k).apply();e.setText("");}
   if(!p.contains("key")){e.setError("Enter the 32-character pairing code");return;}
   startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));});
  Button clear=new Button(this);clear.setText("Disconnect and clear local data");v.addView(clear);clear.setOnClickListener(x->{p.edit().clear().apply();startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));});
  v.addView(state);
  state.post(new Runnable(){public void run(){if(isDestroyed())return;state.setText("\n"+(p.contains("key")?"Code saved":"Disconnected")+"\n"+p.getString("status","Waiting for a supported payment"));state.postDelayed(this,2500);}});
 }
 public static class Listener extends NotificationListenerService {
  final ScheduledExecutorService work=Executors.newSingleThreadScheduledExecutor();
  public void onCreate(){super.onCreate();work.scheduleWithFixedDelay(this::flush,2,90,TimeUnit.SECONDS);}
  public void onDestroy(){work.shutdownNow();super.onDestroy();}
  static String find(String re,String s){Matcher m=Pattern.compile(re,Pattern.CASE_INSENSITIVE).matcher(s);return m.find()?m.group(1):"";}
  public void onNotificationPosted(StatusBarNotification n){
   if(n==null||!prefs(this).contains("key"))return;
   String pkg=n.getPackageName(),ch="app",id="";
   switch(pkg){
    case "com.google.android.apps.messaging":ch="sms";break;
    case "com.google.android.gm":ch="email";break;
    case "com.techlogix.mobilinkcustomer":id="jc";break;
    case "pk.com.telenor.phoenix":id="ep";break;
    case "com.ibm.jazzcashmerchant":id="biz";break;
    default:return;
   }
   Notification a=n.getNotification();if((a.flags&Notification.FLAG_GROUP_SUMMARY)!=0)return;
   Bundle b=a.extras;if(b==null)return;
   String title=String.valueOf(b.getCharSequence(Notification.EXTRA_TITLE,"")).trim();
   String s=(b.getCharSequence(Notification.EXTRA_BIG_TEXT,b.getCharSequence(Notification.EXTRA_TEXT,""))+"").replaceAll("\\s+"," ").trim();
   if(ch.equals("sms")){if(title.equals("8558"))id="jc";else if(title.equalsIgnoreCase("Easypaisa"))id="ep";else return;}
   if(ch.equals("email")){if(!title.equalsIgnoreCase("JazzCashAlert")||!s.toLowerCase(Locale.ROOT).contains("qr payment"))return;id="biz";}
   if(s.matches("(?i).*\\b(otp|pin|mpin|verification code|sent to|debited|reversed|refund)\\b.*"))return;
   if(!s.matches("(?i).*\\breceived\\b.*"))return;
   String tid=find("\\b(?:TID|Trx\\s*ID|Transaction\\s*ID)\\s*[:#.-]?\\s*(\\d{8,24})\\b",s);
   String amt=find("(?:received(?: a QR payment of)?\\s*(?:Rs\\.?|PKR)?\\s*)([0-9][0-9,]*(?:\\.\\d{1,2})?)(?=\\s*(?:PKR|from|via|$))",s);
   if(amt.isEmpty())amt=find("(?:Rs\\.?|PKR)\\s*([0-9][0-9,]*(?:\\.\\d{1,2})?)\\s+received\\b",s);
   if(tid.isEmpty()||amt.isEmpty())return;
   try{
    String key="q"+id+tid;
    JSONObject j=new JSONObject().put("provider_id",id).put("channel",ch).put("ref",tid).put("paid",amt.replace(",","")).put("ts",System.currentTimeMillis());
    SharedPreferences p=prefs(this);if(p.getAll().size()>102)return;
    p.edit().putString(key,j.toString()).apply();work.execute(this::flush);
   }catch(Exception ignored){}
  }
  void flush(){
   SharedPreferences p=prefs(this);String secret=p.getString("key","");if(secret.isEmpty())return;
   for(String key:p.getAll().keySet())if(key.startsWith("q")){
    HttpURLConnection c=null;
    try{
     JSONObject j=new JSONObject(p.getString(key,"{}"));
     if(System.currentTimeMillis()-j.getLong("ts")>21600000){p.edit().remove(key).apply();continue;}
     j.remove("ts");j.put("device",secret);
     c=(HttpURLConnection)new URL("https://exeafeygfhvgqoapqipl.supabase.co/rest/v1/rpc/af_review_signal").openConnection();
     c.setInstanceFollowRedirects(false);c.setConnectTimeout(7500);c.setReadTimeout(7500);c.setDoOutput(true);c.setRequestProperty("apikey","sb_publishable_T12SO9BUUivsJDrdrZ3w3Q_jrerOzP6");c.setRequestProperty("Content-Type","application/json");
     try(OutputStream out=c.getOutputStream()){out.write(j.toString().getBytes("UTF-8"));}
     try(BufferedReader in=new BufferedReader(new InputStreamReader(c.getInputStream()))){
      if(!"true".equals(in.readLine())){p.edit().putString("status","Check pairing code or detection switch").apply();return;}}
     p.edit().remove(key).putString("status","Last alert synced · "+new Date()).apply();
    }catch(Exception ex){p.edit().putString("status","Payment queued · retrying").apply();return;}finally{if(c!=null)c.disconnect();}
   }
  }
 }
}
EOF
"$BT/aapt2" link -o app.apk -I "$JAR" --manifest AndroidManifest.xml --min-sdk-version 28 --target-sdk-version 35
javac -source 8 -target 8 -bootclasspath "$JAR" -d classes Helper.java
"$BT/d8" --lib "$JAR" --min-api 28 --output dex classes/com/aftopups/review/*.class
zip -j app.apk dex/classes.dex
"$BT/zipalign" -f 4 app.apk aligned.apk
pass=$(openssl rand -hex 20)
keytool -genkeypair -keystore "$RUNNER_TEMP/helper.p12" -keyalg RSA -keysize 3072 -alias helper -validity 3650 -dname "CN=AF Payment Helper" -storepass "$pass"
"$BT/apksigner" sign --ks "$RUNNER_TEMP/helper.p12" --ks-pass "pass:$pass" --out AF-Payment-Helper.apk aligned.apk
"$BT/apksigner" verify --verbose AF-Payment-Helper.apk
