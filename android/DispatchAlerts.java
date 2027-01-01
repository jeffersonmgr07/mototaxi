package pe.mototaxi.test;

import android.app.*;
import android.content.*;
import android.os.*;
import android.location.*;
import java.io.*;
import java.net.*;
import java.util.*;
import java.util.concurrent.*;
import org.json.*;

// Explicitly started by the rider search or the driver's online switch.
// No credential or position is persisted. Android owns sound, DND and vibration.
public final class DispatchAlerts extends Service implements LocationListener {
 static volatile boolean running,visible;
 static volatile boolean cancelled;
 private String sid;
 private static final Set<String> sent=new LinkedHashSet<>();
 private String key;
 private boolean driver;
 private static volatile Location fix;
 static String recentLocation(){
  Location l=fix;
  if(!running||l==null)return "";
  long age=(SystemClock.elapsedRealtimeNanos()-l.getElapsedRealtimeNanos())/1000000L;
  if(age<0||age>30000)return "";
  return "["+l.getLatitude()+","+l.getLongitude()+","+l.getAccuracy()+","+age+"]";
 }
 private volatile boolean stopped;
 private long lastPresence=-15000,watchStarted,lastRetry;
 private volatile boolean lost;
 private String status="";
 private void status(String msg){
  if(!driver||stopped||status.equals(msg))return;
  status=msg;
  Notification n=new Notification.Builder(this,"connected").setSmallIcon(android.R.drawable.ic_menu_mylocation)
    .setContentTitle("MotoDriver · Conductor").setContentText(msg).setOngoing(true).setOnlyAlertOnce(true).setContentIntent(open(this)).build();
  try{getSystemService(NotificationManager.class).notify(94,n);}catch(SecurityException ignored){}
 }
 private void renewGps(){
  if(manager==null||stopped||cancelled)return;
  for(String provider:new String[]{"gps","network"}){
   try{
    if(!manager.getAllProviders().contains(provider))continue;
    manager.requestLocationUpdates(provider,8000,0,this,Looper.getMainLooper());
    Location last=manager.getLastKnownLocation(provider);
    if(last!=null)onLocationChanged(last);
   }catch(IllegalArgumentException|SecurityException unavailable){}
  }
 }
 private LocationManager manager;
 private android.net.ConnectivityManager connectivity;
 private final android.net.ConnectivityManager.NetworkCallback network=new android.net.ConnectivityManager.NetworkCallback(){
  @Override public void onAvailable(android.net.Network n){
   if(stopped||cancelled)return;
   try{jobs.execute(()->{lastPresence=-15000;check();});}catch(RejectedExecutionException ignored){}
  }
  @Override public void onLost(android.net.Network n){status("Sin internet · Reconectando…");}
 };
 private final ScheduledExecutorService jobs=Executors.newSingleThreadScheduledExecutor();
 public IBinder onBind(Intent i){return null;}
 private static PendingIntent open(Context c){
  return PendingIntent.getActivity(c,0,new Intent(c,MainActivity.class).putExtra("dispatch",true).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),PendingIntent.FLAG_IMMUTABLE);
 }
 static synchronized void alert(Context c,String id,String title,String body){
  if(sent.contains(id)||id.length()>120)return;
  if(visible){
   sent.add(id);
   if(sent.size()>300)sent.remove(sent.iterator().next());
   return;
  }
  NotificationManager nm=c.getSystemService(NotificationManager.class);
  if(!nm.areNotificationsEnabled())return;
  NotificationChannel ch=new NotificationChannel("rides94","Solicitudes y viajes",NotificationManager.IMPORTANCE_HIGH);
  ch.enableVibration(true);
  ch.setSound(android.provider.Settings.System.DEFAULT_NOTIFICATION_URI,new android.media.AudioAttributes.Builder().setUsage(android.media.AudioAttributes.USAGE_NOTIFICATION_EVENT).build());
  nm.createNotificationChannel(ch);
  Notification n=new Notification.Builder(c,"rides94").setSmallIcon(android.R.drawable.ic_dialog_info)
   .setContentTitle(title).setContentText(body).setStyle(new Notification.BigTextStyle().bigText(body))
   .setVisibility(Notification.VISIBILITY_PRIVATE).setCategory(Notification.CATEGORY_EVENT)
   .addAction(android.R.drawable.ic_menu_view,id.startsWith("request:")?"Ver solicitud":"Abrir Moto Driver",open(c))
   .setContentIntent(open(c)).setAutoCancel(true).setTimeoutAfter(id.startsWith("bid:")?15000:60000).build();
  try{nm.notify(id,94,n);sent.add(id);if(sent.size()>300)sent.remove(sent.iterator().next());}catch(SecurityException ignored){}
 }
 public int onStartCommand(Intent i,int flags,int startId){
  if(i==null){stopSelf();return START_NOT_STICKY;}
  sid=i.getStringExtra("sid");key=i.getStringExtra("key");
  if(running)return driver?START_REDELIVER_INTENT:START_NOT_STICKY;
  driver=getPackageName().endsWith("driver");
  NotificationManager nm=getSystemService(NotificationManager.class);
  nm.createNotificationChannel(new NotificationChannel("connected","Estado de conexión",NotificationManager.IMPORTANCE_LOW));
  Notification n=new Notification.Builder(this,"connected").setSmallIcon(android.R.drawable.ic_menu_mylocation)
   .setContentTitle(driver?"Moto Driver · En línea":"Moto Driver · Viaje activo")
   .setContentText(driver?"GPS activo para solicitudes hasta 10 km":"Buscando novedades de tu viaje")
   .setContentIntent(open(this)).setOngoing(true).build();
  try{
   startForeground(94,n);
   if(driver){
    manager=getSystemService(LocationManager.class);
    watchStarted=SystemClock.elapsedRealtime();
    renewGps();
   }
   running=true;
   if(driver){
    connectivity=getSystemService(android.net.ConnectivityManager.class);
    try{connectivity.registerDefaultNetworkCallback(network);}catch(RuntimeException ignored){connectivity=null;}
   }
   jobs.scheduleWithFixedDelay(this::check,1,4,TimeUnit.SECONDS);
  }catch(RuntimeException e){stopSelf();}
  return driver?START_REDELIVER_INTENT:START_NOT_STICKY;
 }
 public void onLocationChanged(Location l){Location prev=fix;
  if(l.hasAccuracy()&&l.getAccuracy()<=150&&(prev==null||l.getElapsedRealtimeNanos()>prev.getElapsedRealtimeNanos()))fix=l;}
 public void onProviderDisabled(String p){}
 public void onProviderEnabled(String p){}
 public void onStatusChanged(String p,int s,Bundle b){}
 private String rpc(String op,JSONObject data)throws Exception{
  if(stopped||cancelled)throw new SecurityException();
  String token=Session.access(this,sid,key);
  if(stopped||cancelled)throw new SecurityException();
  HttpURLConnection c=(HttpURLConnection)new URL("https://efoymqtsceiouueiezxa.supabase.co/rest/v1/rpc/moto_market").openConnection();
  try{
   c.setRequestMethod("POST");c.setInstanceFollowRedirects(false);c.setDoOutput(true);c.setConnectTimeout(7000);c.setReadTimeout(7000);
   c.setRequestProperty("apikey",key);c.setRequestProperty("Authorization","Bearer "+token);c.setRequestProperty("Content-Type","application/json");
   try(OutputStream out=c.getOutputStream()){out.write(new JSONObject().put("op",op).put("data",data).toString().getBytes("UTF-8"));}
   if(c.getResponseCode()==401||c.getResponseCode()==403)throw new SecurityException();
   try(Scanner in=new Scanner(c.getInputStream(),"UTF-8")){return in.useDelimiter("\\A").next();}
  }finally{c.disconnect();}
 }
 private String price(int cents){return String.format(Locale.US,"S/ %.2f",cents/100.0);}
 private String leg(double km){return String.format(Locale.US,"%.1f km · %d min",km*1.3,Math.max(1,(int)Math.ceil(km*5.2)));}
 private void check(){
  if(stopped||cancelled)return;
  if(driver){
   long now=SystemClock.elapsedRealtime();
   if(recentLocation().isEmpty()&&now-watchStarted>30000){
    if(now-lastRetry>15000){lastRetry=now;renewGps();}
    status("Sin ubicación reciente. Revisa el GPS y la batería.");
    if(!lost){lost=true;alert(this,"gps:"+now,"GPS sin actualizar","Activa la ubicación precisa y revisa la señal.");}
   }else if(!recentLocation().isEmpty()){
    lost=false;
    if(visible)status("GPS activo · MotoDriver abierto");
   }
  }
  if(visible)return;
  try{
   JSONArray rides=new JSONArray(rpc("tracking",new JSONObject()));
   if(stopped||cancelled)return;
   if(driver&&!lost)status("En línea · GPS activo");
   boolean active=false;
   for(int j=0;j<rides.length();j++){
    JSONObject r=rides.getJSONObject(j);
    if(r.optBoolean("me")!=driver)continue;
    active=true;
    if(!r.isNull("last_message"))alert(this,"chat:"+r.getString("last_message"),"Mensaje de tu viaje","Toca para ver el mensaje");
    String status=r.getString("status");
    if(driver&&"arrived".equals(status)&&!r.isNull("on_way"))alert(this,"way:"+r.getString("ride"),"Tu pasajero ya está saliendo","Recibió tu aviso de llegada");
    String msg=driver?"Servicio confirmado":("arrived".equals(status)?"Tu conductor llegó al recojo":"started".equals(status)?"Viaje iniciado":"Tu conductor está en camino");
    alert(this,"ride:"+r.getString("ride")+":"+status,msg,"Unidad "+r.optString("plate"));
   }
   if(active)return;
   if(driver){
    Location l=fix;
    if(l==null)return;
    long age=(SystemClock.elapsedRealtimeNanos()-l.getElapsedRealtimeNanos())/1000000L;
    if(age<0||age>=30000)return;
    if(SystemClock.elapsedRealtime()-lastPresence>=15000){
     rpc("presence",new JSONObject().put("lat",l.getLatitude()).put("lon",l.getLongitude()).put("age",age));
     lastPresence=SystemClock.elapsedRealtime();
    }
    JSONArray rows=new JSONArray(rpc("requests",new JSONObject().put("near",true).put("expand",true).put("lat",l.getLatitude()).put("lon",l.getLongitude())));
    for(int j=0;!stopped&&j<rows.length();j++){
     JSONObject r=rows.getJSONObject(j);
     if(!r.isNull("mine"))continue;
     if(!r.isNull("declined"))alert(this,"decline:"+r.getString("declined"),"Oferta rechazada","Tu oferta de "+price(r.getInt("rejected_price"))+" fue rechazada. Puedes enviar otra.");
     if(!r.isNull("declined")||!r.isNull("bid_end"))continue;
     alert(this,"request:"+r.getString("id")+":"+r.getInt("offer"),"Nueva solicitud · "+price(r.getInt("offer")),
       r.optString("from_label","Recojo")+" → "+r.optString("to_label","Destino")+"\nAl recojo ≈ "+leg(r.getDouble("pickup_km"))+"\nViaje ≈ "+leg(r.getDouble("trip_km")));
    }
   }else{
    JSONObject s=new JSONObject(rpc("options",new JSONObject()));
    if(!s.has("id")||java.time.Instant.parse(s.getString("expires")).isBefore(java.time.Instant.now())){stopSelf();return;}
    if(s.optInt("passes")>0)alert(this,"pass:"+s.getString("id")+":"+s.optInt("offer")+":"+s.getInt("passes"),"Un conductor rechazó tu oferta","Seguimos buscando conductores");
    JSONArray bids=s.getJSONArray("bids");
    for(int j=0;!stopped&&j<bids.length();j++){
     JSONObject b=bids.getJSONObject(j);
     alert(this,"bid:"+b.getString("id"),"Nueva oferta · "+price(b.getInt("price")),"Toca para revisar la propuesta");
    }
   }
  }catch(SecurityException denied){
   if(!cancelled&&!stopped)alert(this,"auth:"+SystemClock.elapsedRealtime(),"Sesión no disponible","Abre MotoDriver para volver a conectarte.");
   stopSelf();
  }catch(Exception ignored){status("Reconectando · Revisa tu conexión a internet");}
 }
 @Override public void onTimeout(int startId,int type){stopSelf();}
 @Override public void onDestroy(){
  stopped=true;running=false;fix=null;jobs.shutdownNow();
  if(connectivity!=null)try{connectivity.unregisterNetworkCallback(network);}catch(RuntimeException ignored){}
  if(manager!=null)manager.removeUpdates(this);
  super.onDestroy();
 }
}
