import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import Fase0Real from './Fase0Real';
import './styles.css';

registerSW({ immediate: true });

function Shell() {
  const [demo, setDemo] = useState(false);
  return demo ? <><button style={{position:'fixed',right:12,bottom:12,zIndex:1000}} onClick={()=>setDemo(false)}>Voltar à Fase 0 real</button><App/></> : <Fase0Real demo={()=>setDemo(true)}/>;
}
createRoot(document.getElementById('root')!).render(<StrictMode><Shell/></StrictMode>);
