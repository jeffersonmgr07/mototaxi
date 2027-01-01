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

import org.json.JSONObject;
import java.net.*;
import android.content.Context;
import java.util.Scanner;

// The app and both foreground services share one encrypted session. Never put a bearer token in a restart intent.
final class Session {
  private static SecretKey key() throws Exception{
   KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);
   if(ks.containsAlias("session"))return (SecretKey)ks.getKey("session",null);
   KeyGenerator g=KeyGenerator.getInstance("AES","AndroidKeyStore");
   g.init(new KeyGenParameterSpec.Builder("session",KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
     .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
   return g.generateKey();
  }
  static synchronized String read(android.content.Context context,String name){
   if(!name.startsWith("moto-04"))return null;
   String data=context.getSharedPreferences("vault",0).getString(name,null);
   if(data==null)return null;
   try{
    String[] pair=data.split(":");Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
    c.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,Base64.decode(pair[0],2)));
    c.updateAAD(name.getBytes("UTF-8"));return new String(c.doFinal(Base64.decode(pair[1],2)),"UTF-8");
   }catch(Exception ex){erase(context,name);return null;}
  }
  static synchronized boolean save(android.content.Context context,String name,String data){
   if(!name.startsWith("moto-04"))return false;
   try{
    Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,key());c.updateAAD(name.getBytes("UTF-8"));
    String sealed=Base64.encodeToString(c.getIV(),2)+":"+Base64.encodeToString(c.doFinal(data.getBytes("UTF-8")),2);
    return context.getSharedPreferences("vault",0).edit().putString(name,sealed).commit();
   }catch(Exception ex){return false;}
  }
  static synchronized void erase(android.content.Context context,String name){context.getSharedPreferences("vault",0).edit().remove(name).apply();}
 static String id(String jwt){
  try{return new JSONObject(new String(Base64.decode(jwt.split("[.]")[1],Base64.URL_SAFE|Base64.NO_WRAP|Base64.NO_PADDING),"UTF-8")).getString("session_id");}
  catch(Exception e){return "";}
 }
 private static final Object rotation=new Object();
 static String access(Context c,String sid,String key)throws Exception{
  synchronized(rotation){
   if(sid==null||sid.isEmpty())throw new SecurityException();
   String stored=read(c,"moto-04");
   if(stored==null)throw new SecurityException();
   JSONObject s=new JSONObject(stored);
   String jwt=s.getString("access_token");
   if(!sid.equals(id(jwt)))throw new SecurityException();
   long now=System.currentTimeMillis()/1000;
   if(s.optLong("expires_at")>now+90 || (DispatchAlerts.visible&&s.optLong("expires_at")>now+5))return jwt;
   HttpURLConnection h=(HttpURLConnection)new URL("https://efoymqtsceiouueiezxa.supabase.co/auth/v1/token?grant_type=refresh_token").openConnection();
   try{
    h.setRequestMethod("POST");h.setDoOutput(true);h.setInstanceFollowRedirects(false);
    h.setConnectTimeout(7000);h.setReadTimeout(7000);
    h.setRequestProperty("apikey",key);h.setRequestProperty("Content-Type","application/json");
    try(OutputStream out=h.getOutputStream()){out.write(new JSONObject().put("refresh_token",s.getString("refresh_token")).toString().getBytes("UTF-8"));}
    int code=h.getResponseCode();
    if(code>=500||code==429||code==408)throw new IOException();
    synchronized(Session.class){
     String latest=read(c,"moto-04");
     if(latest==null)throw new SecurityException();
     if(!stored.equals(latest)){
      String newer=new JSONObject(latest).getString("access_token");
      if(!sid.equals(id(newer)))throw new SecurityException();
      return newer;
     }
     if(code!=200)throw new SecurityException();
     JSONObject fresh;
     try(Scanner in=new Scanner(h.getInputStream(),"UTF-8")){fresh=new JSONObject(in.useDelimiter("\\A").next());}
     String next=fresh.getString("access_token");
     if(!sid.equals(id(next))||fresh.getString("refresh_token").isEmpty())throw new SecurityException();
     if(!fresh.has("expires_at"))fresh.put("expires_at",now+fresh.getLong("expires_in"));
     if(!save(c,"moto-04",fresh.toString()))throw new IOException();
     return next;
    }
   }finally{h.disconnect();}
  }
 }
}
