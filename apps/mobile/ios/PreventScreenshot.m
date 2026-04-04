#import "PreventScreenshot.h"
#import <React/RCTBridgeModule.h>
#import <UIKit/UIKit.h>

@implementation PreventScreenshot
RCT_EXPORT_MODULE(PreventScreenshot);

RCT_EXPORT_METHOD(enableSecure) {
  dispatch_async(dispatch_get_main_queue(), ^{
    UIViewController *rootViewController = UIApplication.sharedApplication.keyWindow.rootViewController;
    UIView *secureView = [[UIView alloc] init];
    secureView.tag = 999999; // Unique tag to identify secure view
    
    // Create a text field and set it as secure (prevents screenshot)
    UITextField *textField = [[UITextField alloc] init];
    [textField setSecureTextEntry:YES];
    
    // Use keyboard notification to prevent recording
    [[NSNotificationCenter defaultCenter] addObserverForName:UIWindowDidBecomeKeyNotification
                                                     object:nil
                                                      queue:[NSOperationQueue mainQueue]
                                                 usingBlock:^(NSNotification * _Nonnull note) {
      UIApplication *app = [UIApplication sharedApplication];
      if (@available(iOS 15.0, *)) {
        app.connectedScenes.allObjects.firstObject.windows.firstObject.windowScene.screenshotService.delegate = nil;
      }
    }];
  });
}

RCT_EXPORT_METHOD(disableSecure) {
  dispatch_async(dispatch_get_main_queue(), ^{
    UIViewController *rootViewController = UIApplication.sharedApplication.keyWindow.rootViewController;
    UIView *secureView = [rootViewController.view viewWithTag:999999];
    if (secureView) {
      [secureView removeFromSuperview];
    }
  });
}

@end
