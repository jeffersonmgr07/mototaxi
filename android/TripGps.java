package pe.mototaxi.test;

import android.app.*;
import android.content.Intent;
import android.location.*;
import android.os.*;
import java.net.*;
import java.io.OutputStream;
import java.util.concurrent.*;
import org.json.JSONObject;

// The session is held in memory only. Never restart after process death.
public final class TripGps extends Service implements LocationListener {
 static volatile String active="";
 private final Handler main=new Handler(Looper.getMainLooper());
 private final ExecutorService worker=Executors.newSingleThreadExecutor();
 private LocationManager manager;
 private volatile boolean stopped;
 private boolean sending;
 private String ride,jwt,key;
 private long last;
 public IBinder onBind(Intent i){return null;}
 public int onStartCommand(Intent i,int flags,int startId){
  if(i==null||"stop".equals(i.getAction())){stopSelf();return START_NOT_STICKY;}
  if(manager!=null)return START_NOT_STICKY;
  ride=i.getStringExtra("ride");jwt=i.getStringExtra("jwt");key=i.getStringExtra("key");
  NotificationManager nm=getSystemService(NotificationManager.class);
  nm.createNotificationChannel(new NotificationChannel("trip","Viaje en curso",NotificationManager.IMPORTANCE_LOW));
  PendingIntent stop=PendingIntent.getService(this,1,new Intent(this,TripGps.class).setAction("stop"),PendingIntent.FLAG_IMMUTABLE);
  Notification n=new Notification.Builder(this,"trip").setSmallIcon(android.R.drawable.ic_menu_mylocation)
    .setContentTitle("MotoDriver · GPS activo").setContentText("Compartiendo ubicación durante el viaje")
    .setOngoing(true).addAction(android.R.drawable.ic_delete,"Detener",stop).build();
  try{
   startForeground(27,n);
   manager=getSystemService(LocationManager.class);
   boolean registered=false;
   for(String provider:new String[]{LocationManager.GPS_PROVIDER,LocationManager.NETWORK_PROVIDER}){
    try{
     if(!manager.isProviderEnabled(provider))continue;
     manager.requestLocationUpdates(provider,5000,0,this);
     registered=true;
     Location recent=manager.getLastKnownLocation(provider);
     if(recent!=null)onLocationChanged(recent);
    }catch(IllegalArgumentException ignored){}
   }
   if(!registered){stopSelf();return START_NOT_STICKY;}
   active=ride;last=SystemClock.elapsedRealtime();

   main.postDelayed(new Runnable(){public void run(){
    if(stopped)return;
    if(SystemClock.elapsedRealtime()-last>60000&&!sending)send(null);
    main.postDelayed(this,30000);
   }},30000);
  }catch(RuntimeException e){stopSelf();}
  return START_NOT_STICKY;
 }
 public void onLocationChanged(Location l){
  if(!sending&&l.hasAccuracy()&&l.getAccuracy()<=150&&SystemClock.elapsedRealtimeNanos()-l.getElapsedRealtimeNanos()<20000000000L)send(l);
 }
 private void send(Location l){
  if(stopped)return;
  sending=true;
  worker.execute(()->{
   HttpURLConnection c=null;
   try{
    JSONObject data=new JSONObject().put("ride",ride);
    if(l!=null)data.put("lat",l.getLatitude()).put("lon",l.getLongitude()).put("accuracy",(int)Math.ceil(l.getAccuracy()));
    byte[] payload=new JSONObject().put("op",l==null?"tracking":"gps").put("data",data).toString().getBytes("UTF-8");
    c=(HttpURLConnection)new URL("https://efoymqtsceiouueiezxa.supabase.co/rest/v1/rpc/moto_market").openConnection();
    c.setInstanceFollowRedirects(false);c.setConnectTimeout(7000);c.setReadTimeout(7000);
    c.setRequestMethod("POST");c.setDoOutput(true);c.setRequestProperty("Content-Type","application/json");
    c.setRequestProperty("apikey",key);c.setRequestProperty("Authorization","Bearer "+jwt);
    try(OutputStream out=c.getOutputStream()){out.write(payload);}
    int response=c.getResponseCode();
    if(response>=500||response==429)throw new java.io.IOException();
    if(response!=200)throw new Exception();
    if(l==null)try(java.util.Scanner s=new java.util.Scanner(c.getInputStream(),"UTF-8")){
     if(!s.useDelimiter("\\A").next().contains(ride))throw new Exception();
    }
    main.post(()->{sending=false;last=SystemClock.elapsedRealtime();});
   }catch(java.io.IOException network){
    main.post(()->{sending=false;if(SystemClock.elapsedRealtime()-last>180000)stopSelf();});
   }catch(Exception e){stopSelf();}
   finally{if(c!=null)c.disconnect();}
  });
 }
 public void onStatusChanged(String p,int status,Bundle b){}
 public void onProviderDisabled(String p){/* Keep listening to the remaining provider. */}
 public void onProviderEnabled(String p){}
 public void onDestroy(){
  active="";stopped=true;main.removeCallbacksAndMessages(null);
  if(manager!=null)manager.removeUpdates(this);
  worker.shutdownNow();stopForeground(true);super.onDestroy();
 }
}
