package pe.mototaxi.test;
import android.app.Activity;
import android.os.Bundle;
import android.webkit.*;
import android.net.Uri;
import java.io.*;
import android.content.Intent;
import android.view.View;
import android.hardware.biometrics.*;
import android.security.keystore.*;
import java.security.KeyStore;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import android.util.Base64;
import java.util.Collections;

public final class MainActivity extends Activity {
 private WebView web;
 private GeolocationPermissions.Callback locationCallback;
 private String locationOrigin;
 @Override public void onRequestPermissionsResult(int request,String[] permissions,int[] results){
  super.onRequestPermissionsResult(request,permissions,results);
  if(request==37 && locationCallback!=null){
   boolean granted=checkSelfPermission("android.permission.ACCESS_COARSE_LOCATION")==0;
   locationCallback.invoke(locationOrigin,granted,false);
   locationCallback=null;
  }
 }
 private static final String HOST="appassets.androidplatform.net";
 private static final String API="efoymqtsceiouueiezxa.supabase.co";
 private boolean local(Uri u){return "https".equals(u.getScheme()) && HOST.equals(u.getHost());}
 private boolean needsUnlock=true, prompting=false, loaded=false;
 private Uri redirect;
 private boolean dispatchRequested;
 private ValueCallback<Uri[]> files;
 private final Vault vault=new Vault();
 private String home(){
  Uri.Builder b=Uri.parse("https://"+HOST+"/piloto.html").buildUpon().appendQueryParameter("role",vault.role());
  if(redirect!=null && ("pe.mototaxi."+vault.role()).equals(redirect.getScheme()) && "auth".equals(redirect.getHost()) && "/callback".equals(redirect.getPath())){
   for(String name:new String[]{"code","sb_flow_id","error"})if(redirect.getQueryParameter(name)!=null)b.appendQueryParameter(name,redirect.getQueryParameter(name));
  }
  redirect=null;return b.build().toString();
 }
 private void display(){
  needsUnlock=false;web.onResume();web.setVisibility(View.VISIBLE);
  if(!loaded||redirect!=null){loaded=true;web.loadUrl(home());}
  else if(dispatchRequested){dispatchRequested=false;web.evaluateJavascript("window.dispatchEvent(new Event('dispatchOpen'))",null);}
 }
 @Override protected void onNewIntent(Intent next){super.onNewIntent(next);redirect=next.getData();dispatchRequested=next.getBooleanExtra("dispatch",false);}
 @Override protected void onStop(){
  DispatchAlerts.visible=false;
  if(vault.locked()){needsUnlock=true;web.setVisibility(View.INVISIBLE);web.onPause();}
  super.onStop();
 }
 @Override protected void onResume(){
  super.onResume();DispatchAlerts.visible=true;
  if(!prompting){if(needsUnlock&&vault.locked())authenticate(false);else display();}
 }
 private void authenticate(boolean toggle){
  if(prompting)return;
  if(!vault.canLock()){finish();return;}
  prompting=true;
  new BiometricPrompt.Builder(this).setTitle("Mototaxi · Acceso local")
   .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG|BiometricManager.Authenticators.DEVICE_CREDENTIAL)
   .build().authenticate(new android.os.CancellationSignal(),getMainExecutor(),new BiometricPrompt.AuthenticationCallback(){
    @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result){
     prompting=false;
     if(toggle){getSharedPreferences("prefs",0).edit().putBoolean("lock",!vault.locked()).apply();web.reload();}
     display();
    }
    @Override public void onAuthenticationError(int code,CharSequence reason){prompting=false;if(!toggle||needsUnlock)finish();}
   });
 }
 private boolean askedAlerts=false;
 public class Vault {
  @JavascriptInterface public void dialPolice(){
   runOnUiThread(()->{try{startActivity(new Intent(Intent.ACTION_DIAL,Uri.parse("tel:105")));}catch(android.content.ActivityNotFoundException ignored){}});
  }
  @JavascriptInterface public void askAlerts(){
   runOnUiThread(()->{
    if(!askedAlerts&&android.os.Build.VERSION.SDK_INT>=33&&checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=0){
     askedAlerts=true;requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},39);
    }
   });
  }
  @JavascriptInterface public String dispatchFix(){
   if(!"driver".equals(role())||checkSelfPermission("android.permission.ACCESS_FINE_LOCATION")!=0)return "";
   return DispatchAlerts.recentLocation();
  }
  @JavascriptInterface public boolean listening(){return DispatchAlerts.running;}
  @JavascriptInterface public void shareTrip(String text){
   if(text!=null&&text.length()<1000)runOnUiThread(()->startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT,text),"Compartir mi viaje")));
  }
  @JavascriptInterface public void alertTrip(String id,String title,String body){
   DispatchAlerts.alert(MainActivity.this,id,title,body);
  }
  @JavascriptInterface public void stopAlerts(){stopService(new Intent(MainActivity.this,DispatchAlerts.class));}
  @JavascriptInterface public void listen(String jwt,String key){
   if(jwt==null||jwt.isEmpty())return;
   if(DispatchAlerts.running){DispatchAlerts.token=jwt;return;}
   runOnUiThread(()->{
    if(!DispatchAlerts.visible)return;
    if(android.os.Build.VERSION.SDK_INT>=33&&checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=0){
     if(!askedAlerts){askedAlerts=true;requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},39);}
     return;
    }
    if("driver".equals(role())&&checkSelfPermission("android.permission.ACCESS_FINE_LOCATION")!=0)return;
    try{startForegroundService(new Intent(MainActivity.this,DispatchAlerts.class).putExtra("jwt",jwt).putExtra("key",key));}
    catch(RuntimeException ex){android.widget.Toast.makeText(MainActivity.this,"No se pudieron activar los avisos en segundo plano",android.widget.Toast.LENGTH_LONG).show();}
   });
  }
  @JavascriptInterface public void stopGps(){stopService(new Intent(MainActivity.this,TripGps.class));}
  @JavascriptInterface public String currentGps(){return TripGps.active;}
  @JavascriptInterface public boolean startGps(String ride,String jwt,String key){
   if(!"driver".equals(role())||!ride.matches("[a-f0-9-]{36}")||checkSelfPermission("android.permission.ACCESS_FINE_LOCATION")!=0)return false;
   if(android.os.Build.VERSION.SDK_INT>=33&&checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=0){
    runOnUiThread(()->requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},38));return false;
   }
   try{
    startForegroundService(new Intent(MainActivity.this,TripGps.class).putExtra("ride",ride).putExtra("jwt",jwt).putExtra("key",key));
    return true;
   }catch(RuntimeException e){return false;}
  }
  private SecretKey key() throws Exception{
   KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);
   if(ks.containsAlias("session"))return (SecretKey)ks.getKey("session",null);
   KeyGenerator g=KeyGenerator.getInstance("AES","AndroidKeyStore");
   g.init(new KeyGenParameterSpec.Builder("session",KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
     .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
   return g.generateKey();
  }
  @JavascriptInterface public String role(){return getPackageName().endsWith("driver")?"driver":"passenger";}
  @JavascriptInterface public boolean locked(){return getSharedPreferences("prefs",0).getBoolean("lock",false);}
  @JavascriptInterface public boolean canLock(){return android.os.Build.VERSION.SDK_INT>=30 && getSystemService(BiometricManager.class).canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG|BiometricManager.Authenticators.DEVICE_CREDENTIAL)==BiometricManager.BIOMETRIC_SUCCESS;}
  @JavascriptInterface public void toggle(){runOnUiThread(()->authenticate(true));}
  @JavascriptInterface public void checkout(String link){
   if(!"driver".equals(role())||link==null||!link.matches("https://www[.]mercadopago[.]com(?:[.]pe/checkout/v1/redirect/?|(?:[.]pe)?/mpe/checkout/start)[?]pref_id=[0-9]{1,20}-[a-f0-9-]{36}"))return;
   runOnUiThread(()->{try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(link)));}catch(android.content.ActivityNotFoundException ignored){}});
  }
  @JavascriptInterface public void browse(String link){
   Uri u=Uri.parse(link);
   if("https".equals(u.getScheme())&&API.equals(u.getHost())&&"/auth/v1/authorize".equals(u.getPath())&&"google".equals(u.getQueryParameter("provider")))
    runOnUiThread(()->{try{startActivity(new Intent(Intent.ACTION_VIEW,u));}catch(android.content.ActivityNotFoundException ignored){}});
  }
  @JavascriptInterface public synchronized String read(String name){
   if(!name.startsWith("moto-04"))return null;
   String data=getSharedPreferences("vault",0).getString(name,null);
   if(data==null)return null;
   try{
    String[] pair=data.split(":");Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
    c.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,Base64.decode(pair[0],2)));
    c.updateAAD(name.getBytes("UTF-8"));return new String(c.doFinal(Base64.decode(pair[1],2)),"UTF-8");
   }catch(Exception ex){erase(name);return null;}
  }
  @JavascriptInterface public synchronized boolean save(String name,String data){
   if(!name.startsWith("moto-04"))return false;
   try{
    Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,key());c.updateAAD(name.getBytes("UTF-8"));
    String sealed=Base64.encodeToString(c.getIV(),2)+":"+Base64.encodeToString(c.doFinal(data.getBytes("UTF-8")),2);
    return getSharedPreferences("vault",0).edit().putString(name,sealed).commit();
   }catch(Exception ex){return false;}
  }
  @JavascriptInterface public void erase(String name){getSharedPreferences("vault",0).edit().remove(name).apply();}
 }
 @Override protected void onActivityResult(int request,int result,Intent data){
  super.onActivityResult(request,result,data);
  if(request==19&&files!=null){
   Uri u=data==null?null:data.getData();
   files.onReceiveValue(result==RESULT_OK&&u!=null&&"content".equals(u.getScheme())?new Uri[]{u}:null);files=null;
  }
 }
 @Override public void onCreate(Bundle b){
  super.onCreate(b);
  redirect=getIntent().getData();
  web=new WebView(this);
  web.setVisibility(View.INVISIBLE);
  web.addJavascriptInterface(vault,"Vault");
  web.setWebChromeClient(new WebChromeClient(){
   @Override public void onGeolocationPermissionsShowPrompt(String origin,GeolocationPermissions.Callback cb){
    if(!local(Uri.parse(origin))||locationCallback!=null){cb.invoke(origin,false,false);return;}
    if(checkSelfPermission("android.permission.ACCESS_COARSE_LOCATION")==0){cb.invoke(origin,true,false);return;}
    locationCallback=cb;locationOrigin=origin;
    requestPermissions(new String[]{"android.permission.ACCESS_COARSE_LOCATION","android.permission.ACCESS_FINE_LOCATION"},37);
   }
   @Override public boolean onShowFileChooser(WebView w,ValueCallback<Uri[]> cb,FileChooserParams params){
    if(files!=null)files.onReceiveValue(null);
    files=cb;
    Intent pick=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
    pick.putExtra(Intent.EXTRA_MIME_TYPES,new String[]{"application/pdf","image/png","image/jpeg"});
    try{startActivityForResult(pick,19);return true;}catch(android.content.ActivityNotFoundException ex){files=null;return false;}
   }
  });
  WebSettings s=web.getSettings();
  s.setUserAgentString(s.getUserAgentString()+" MotoDriver/0.10.3 (app.motodriver.lat)");
  s.setJavaScriptEnabled(true);
  s.setDomStorageEnabled(true);
  s.setAllowFileAccess(false);
  s.setAllowContentAccess(false);
  s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
  web.setWebViewClient(new WebViewClient(){
   @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest req){Uri u=req.getUrl();
    if(req.isForMainFrame()&&req.hasGesture()&&local(Uri.parse(view.getUrl()))&&(u.toString().matches("tel:[+][1-9][0-9]{6,14}")||u.toString().matches("https://wa[.]me/[1-9][0-9]{6,14}")||u.toString().matches("https://www[.]google[.]com/maps/dir/[?]api=1&destination=-?[0-9.]+,-?[0-9.]+"))){
     try{startActivity(new Intent("tel".equals(u.getScheme())?Intent.ACTION_DIAL:Intent.ACTION_VIEW,u));}catch(android.content.ActivityNotFoundException ignored){} return true;}
    if(local(u)&&"/piloto.html".equals(u.getPath())){view.addJavascriptInterface(vault,"Vault");view.loadUrl(home());return true;}
    return !local(u);}
   @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest req){
    Uri u=req.getUrl();
    if("https".equals(u.getScheme()) && API.equals(u.getHost()) && !req.isForMainFrame())return null;
    if("driver".equals(vault.role())&&"https".equals(u.getScheme())&&"api.mercadopago.com".equals(u.getAuthority())&&"/platforms/pci/yape/v1/payment".equals(u.getPath())&&!req.isForMainFrame()&&("POST".equals(req.getMethod())||"OPTIONS".equals(req.getMethod())))return null;
    if("https".equals(u.getScheme())&&!req.isForMainFrame()&&"GET".equals(req.getMethod())){
     if("tile.openstreetmap.org".equals(u.getHost())&&u.getPath().matches("/[0-9]+/[0-9]+/[0-9]+[.]png"))return null;
     if("photon.komoot.io".equals(u.getHost())&&("/api/".equals(u.getPath())||"/reverse".equals(u.getPath())))return null;
    }
    String path=u.getPath();
    if(local(u)&&path!=null&&path.matches("/[a-zA-Z0-9_-]+[.](html|js|webmanifest|svg|png|css)")){
     String type=path.endsWith(".js")?"application/javascript":path.endsWith(".svg")?"image/svg+xml":path.endsWith(".png")?"image/png":path.endsWith(".css")?"text/css":path.endsWith(".html")?"text/html":"application/manifest+json";
     try{return new WebResourceResponse(type,"UTF-8",getAssets().open(path.substring(1)));}catch(IOException ignored){}
    }
    return new WebResourceResponse("text/plain","UTF-8",403,"Forbidden",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
   }
  });
  setContentView(web);

 }
}
