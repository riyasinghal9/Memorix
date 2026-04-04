package com.radheradhe.preventscreenshot;

import android.app.Activity;
import android.view.WindowManager;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.ReactContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;

public class PreventScreenshotModule extends ReactContextBaseJavaModule {
  public PreventScreenshotModule(ReactContext reactContext) {
    super(reactContext);
  }

  @Override
  public String getName() {
    return "PreventScreenshot";
  }

  @ReactMethod
  public void enableSecure() {
    Activity activity = getCurrentActivity();
    if (activity != null) {
      activity.getWindow().setFlags(
        WindowManager.LayoutParams.FLAG_SECURE,
        WindowManager.LayoutParams.FLAG_SECURE
      );
    }
  }

  @ReactMethod
  public void disableSecure() {
    Activity activity = getCurrentActivity();
    if (activity != null) {
      activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
    }
  }
}
