package com.aftopups.adminapp;

import android.app.*;import android.content.*;import android.content.pm.PackageManager;import android.net.Uri;import android.os.*;

public final class NotificationHelper {
    static final String PREF="af_admin_notify"; static final String URI="sound_uri"; static final String CHANNEL="af_admin_alerts_v2";
    private NotificationHelper(){}
    static void ensureChannel(Context c){
        if(Build.VERSION.SDK_INT<26)return;
        NotificationManager nm=c.getSystemService(NotificationManager.class);
        NotificationChannel old=nm.getNotificationChannel(CHANNEL); if(old!=null)return;
        Uri sound=null; try{String s=c.getSharedPreferences(PREF,0).getString(URI,null);if(s!=null)sound=Uri.parse(s);}catch(Exception ignored){}
        AudioAttributes aa=new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build();
        NotificationChannel ch=new NotificationChannel(CHANNEL,"AF TOP-UPS Admin Alerts",NotificationManager.IMPORTANCE_HIGH); if(sound!=null)ch.setSound(sound,aa); ch.enableVibration(true); nm.createNotificationChannel(ch);
    }
    static void resetChannel(Context c){if(Build.VERSION.SDK_INT>=26){NotificationManager nm=c.getSystemService(NotificationManager.class);nm.deleteNotificationChannel(CHANNEL);ensureChannel(c);}}
    public static void show(Context c,String id,String title,String body){
        ensureChannel(c);if(!c.getSharedPreferences(PREF,0).getBoolean("enabled",true))return;if(Build.VERSION.SDK_INT>=33&&c.checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=PackageManager.PERMISSION_GRANTED)return;
        Intent i=new Intent(c,MainActivity.class);i.putExtra("order",id);PendingIntent pi=PendingIntent.getActivity(c,Math.abs((id+System.nanoTime()).hashCode()),i,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b=Build.VERSION.SDK_INT>=26?new Notification.Builder(c,CHANNEL):new Notification.Builder(c).setSound(Uri.parse("content://settings/system/notification_sound"));
        b.setSmallIcon(com.aftopups.adminapp.R.drawable.ic_stat_admin).setContentTitle(title==null?"AF TOP-UPS":title).setContentText(body==null?"New admin alert":body).setAutoCancel(true).setContentIntent(pi).setVibrate(new long[]{0,220,120,220}).setShowWhen(true);c.getSystemService(NotificationManager.class).notify(Math.abs((id+System.nanoTime()).hashCode()),b.build());
    }
}
