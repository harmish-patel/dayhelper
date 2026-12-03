import { registerRootComponent } from 'expo';

import App from './App';
import { installGlobalErrorHandler } from './shared/utils/installGlobalErrorHandler';

// Before anything renders, so even startup errors are logged.
installGlobalErrorHandler();

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
