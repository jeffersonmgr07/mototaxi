package pe.mototaxi.test;

import android.app.*;
import android.content.Intent;
import android.location.*;
import android.os.*;
import java.net.*;
import java.io.OutputStream;
import java.util.concurrent.*;
import org.json.JSONObject;

// Resume only the trip associated with the same encrypted session.
public final class TripGps extends Service implements LocationListener {
 static volatile String active="";
 private final Handler main=new Handler(Looper.getMainLooper());
 private final ExecutorService worker=Executors.newSingleThreadExecutor();
 private LocationManager manager;
 private volatile boolean stopped;
 private boolean sending;
 private String ride,sid,key;
 private long last,lastFix;
 private boolean lost;
 public IBinder onBind(Intent i){return null;}
 public int onStartCommand(Intent i,int flags,int startId){
  if(i==null||"stop".equals(i.getAction())){stopSelf();return START_NOT_STICKY;}
  if(manager!=null)return START_REDELIVER_INTENT;
  ride=i.getStringExtra("ride");sid=i.getStringExtra("sid");key=i.getStringExtra("key");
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
     if(!manager.getAllProviders().contains(provider))continue;
     manager.requestLocationUpdates(provider,5000,0,this);
     registered=true;
     Location recent=manager.getLastKnownLocation(provider);
     if(recent!=null)onLocationChanged(recent);
    }catch(IllegalArgumentException ignored){}
   }
   if(!registered){stopSelf();return START_NOT_STICKY;}
   active=ride;lastFix=last=SystemClock.elapsedRealtime();

   main.postDelayed(new Runnable(){public void run(){
    if(stopped)return;
    if(SystemClock.elapsedRealtime()-lastFix>=30000){
     if(!lost){DispatchAlerts.alert(TripGps.this,"lost:"+SystemClock.elapsedRealtime(),"GPS del viaje sin señal","Revisa tu ubicación precisa.");lost=true;}
     for(String p:new String[]{"gps","network"})try{manager.requestLocationUpdates(p,5000,0,TripGps.this);}catch(RuntimeException ignored){}
    }
    if(SystemClock.elapsedRealtime()-last>30000&&!sending)send(null);
    main.postDelayed(this,15000);
   }},15000);
  }catch(RuntimeException e){stopSelf();}
  return START_REDELIVER_INTENT;
 }
 public void onLocationChanged(Location l){
  if(!sending&&l.hasAccuracy()&&l.getAccuracy()<=150&&SystemClock.elapsedRealtimeNanos()-l.getElapsedRealtimeNanos()<20000000000L){lastFix=SystemClock.elapsedRealtime();lost=false;send(l);}
 }
 private void send(Location l){
  if(stopped)return;
  sending=true;
  worker.execute(()->{
   HttpURLConnection c=null;
   try{
    String jwt=Session.access(this,sid,key);
    if(stopped)return;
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
    main.post(()->{sending=false;if(SystemClock.elapsedRealtime()-last>1800000)stopSelf();});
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
