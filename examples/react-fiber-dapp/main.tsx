import * as React from 'react';
import {createRoot} from 'react-dom/client';
import {createRecoveryClient} from '@fibercontinuity/browser-sdk';
import {FiberRecoveryPanel} from '@fibercontinuity/browser-sdk/react';
import {useState} from 'react';
const client=createRecoveryClient();
function Example(){const [notice,setNotice]=useState('');return <main><h1>Independent React integration</h1><p>All records are synthetic. No real node or funds.</p><FiberRecoveryPanel client={client}/><button onClick={()=>{if(!confirm('Clear synthetic records only?'))return;try{client.simulateLoss();setNotice('Synthetic records cleared. Re-run preflight.');}catch{setNotice('Wait for the active operation.');}}}>Simulate loss</button><p role="status">{notice}</p></main>;}
createRoot(document.getElementById('root')!).render(<Example/>);
