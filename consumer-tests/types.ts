import {createRecoveryClient, type RecoveryClient, type RecoveryArchive} from '@fibercontinuity/browser-sdk';
import {createTestnetObserver, type TestnetObserverOptions} from '@fibercontinuity/browser-sdk/fiber-wasm';
const client: RecoveryClient = createRecoveryClient();
const archive: Promise<RecoveryArchive> = client.createBackup('example-password');
const options: TestnetObserverOptions = {fiber:{async invokeCommand(){return null;}},version:'0.9.1',networkIdentity:'testnet-example'};
const observer: RecoveryClient = createTestnetObserver(options);
void archive; void observer;
