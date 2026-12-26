package com.aftopups.adminapp;

import android.Manifest;import android.app.*;import android.content.*;import android.content.pm.PackageManager;import android.media.*;import android.net.Uri;import android.os.*;import android.provider.Settings;import android.view.*;import android.widget.*;

public class NotificationSettingsActivity extends Activity {
 static final int PICK=7101; TextView selected; CheckBox enabled; Button test; SharedPreferences p;
 @Override public void onCreate(Bundle b){super.onCreate(b);p=getSharedPreferences(NotificationHelper.PREF,0);build();}
 void build(){
  LinearLayout root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);root.setPadding(22,18,22,22);root.setBackgroundColor(0xFF080808);
  TextView head=new TextView(this);head.setText("Notification Settings");head.setTextColor(0xFFF6BD25);head.setTextSize(23);head.setTypeface(null,1);root.addView(head);
  TextView sub=new TextView(this);sub.setText("AF TOP-UPS Admin alerts");sub.setTextColor(0xFFB8B0A0);sub.setPadding(0,6,0,22);root.addView(sub);
  enabled=new CheckBox(this);enabled.setText("Admin notifications ON");enabled.setTextColor(0xFFF7F4EC);enabled.setChecked(p.getBoolean("enabled",true));enabled.setOnCheckedChangeListener((v,x)->p.edit().putBoolean("enabled",x).apply());root.addView(enabled);
  selected=new TextView(this);selected.setTextColor(0xFFD7CDBB);selected.setPadding(0,16,0,16);refreshLabel();root.addView(selected);
  Button pick=new Button(this);pick.setText("🎵 Choose Notification Sound");pick.setOnClickListener(v->chooseSound());root.addView(pick);
  Button defaultBtn=new Button(this);defaultBtn.setText("Use Default Sound");defaultBtn.setOnClickListener(v->{p.edit().remove(NotificationHelper.URI).apply();NotificationHelper.resetChannel(this);refreshLabel();});root.addView(defaultBtn);
  test=new Button(this);test.setText("🔔 Test Notification");test.setOnClickListener(v->NotificationHelper.show(this,"TEST","AF TOP-UPS","Notification sound test"));root.addView(test);
  Button system=new Button(this);system.setText("Android Notification Settings");system.setOnClickListener(v->{Intent i=new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);i.putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName());startActivity(i);});root.addView(system);
  setContentView(root);
 }
 void refreshLabel(){String u=p.getString(NotificationHelper.URI,null);selected.setText(u==null?"Sound: Android default":"Sound: Custom sound selected");}
 void chooseSound(){Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT);i.addCategory(Intent.CATEGORY_OPENABLE);i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);i.setType("audio/*");try{startActivityForResult(i,PICK);}catch(Exception e){Toast.makeText(this,"Sound picker unavailable",Toast.LENGTH_SHORT).show();}}
 @Override protected void onActivityResult(int r,int code,Intent d){super.onActivityResult(r,code,d);if(r==PICK&&code==RESULT_OK&&d!=null&&d.getData()!=null){Uri u=d.getData();try{getContentResolver().takePersistableUriPermission(u,Intent.FLAG_GRANT_READ_URI_PERMISSION);}catch(Exception ignored){}p.edit().putString(NotificationHelper.URI,u.toString()).putBoolean("enabled",true).apply();NotificationHelper.resetChannel(this);refreshLabel();Toast.makeText(this,"Custom sound saved",Toast.LENGTH_SHORT).show();}}
}
