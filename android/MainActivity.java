package pe.mototaxi.test;
import android.app.Activity;
import android.os.Bundle;
import android.webkit.*;
import android.net.Uri;
import java.io.*;
import java.util.Collections;

public final class MainActivity extends Activity {
 private WebView web;
 private static final String HOST="appassets.androidplatform.net";
 private static final String API="efoymqtsceiouueiezxa.supabase.co";
 private boolean local(Uri u){return "https".equals(u.getScheme()) && HOST.equals(u.getHost());}
 @Override public void onCreate(Bundle b){
  super.onCreate(b);
  web=new WebView(this);
  WebSettings s=web.getSettings();
  s.setJavaScriptEnabled(true);
  s.setDomStorageEnabled(true);
  s.setAllowFileAccess(false);
  s.setAllowContentAccess(false);
  s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
  web.setWebViewClient(new WebViewClient(){
   @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest req){return !local(req.getUrl());}
   @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest req){
    Uri u=req.getUrl();
    if("https".equals(u.getScheme()) && API.equals(u.getHost()) && !req.isForMainFrame())return null;
    String path=u.getPath();
    if(local(u)&&path!=null&&path.matches("/[a-zA-Z0-9_-]+[.](html|js|webmanifest|svg|png|css)")){
     String type=path.endsWith(".js")?"application/javascript":path.endsWith(".svg")?"image/svg+xml":path.endsWith(".png")?"image/png":path.endsWith(".css")?"text/css":path.endsWith(".html")?"text/html":"application/manifest+json";
     try{return new WebResourceResponse(type,"UTF-8",getAssets().open(path.substring(1)));}catch(IOException ignored){}
    }
    return new WebResourceResponse("text/plain","UTF-8",403,"Forbidden",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
   }
  });
  setContentView(web);
  web.loadUrl("https://"+HOST+"/piloto.html?role="+(getPackageName().endsWith("driver")?"driver":"passenger"));
 }
 @Override public void onBackPressed(){if(web.canGoBack())web.goBack();else super.onBackPressed();}
}
