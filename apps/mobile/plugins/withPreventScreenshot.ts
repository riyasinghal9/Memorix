import { ConfigPlugin, withMainActivity, withBuildGradle } from '@expo/config-plugins';
import * as fs from 'fs';
import * as path from 'path';

const withPreventScreenshot: ConfigPlugin = (config) => {
  // For Android
  config = withMainActivity(config, async (props) => {
    const { modResults } = props;
    
    // Add import statement
    if (!modResults.contents.includes('import com.radheradhe.preventscreenshot.PreventScreenshotPackage;')) {
      const importIndex = modResults.contents.lastIndexOf('import');
      const nextNewline = modResults.contents.indexOf('\n', importIndex);
      modResults.contents = 
        modResults.contents.slice(0, nextNewline + 1) +
        'import com.radheradhe.preventscreenshot.PreventScreenshotPackage;\n' +
        modResults.contents.slice(nextNewline + 1);
    }

    // Register package in getPackages
    if (!modResults.contents.includes('new PreventScreenshotPackage()')) {
      const packagesIndex = modResults.contents.indexOf('protected List<ReactPackage> getPackages()');
      const listIndex = modResults.contents.indexOf('new ArrayList<ReactPackage>(', packagesIndex);
      const newPackageIndex = modResults.contents.indexOf('new', listIndex + 1);
      modResults.contents =
        modResults.contents.slice(0, newPackageIndex) +
        'new PreventScreenshotPackage(),\n      ' +
        modResults.contents.slice(newPackageIndex);
    }

    return props;
  });

  return config;
};

export default withPreventScreenshot;
