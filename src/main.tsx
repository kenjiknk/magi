import { createRoot } from 'react-dom/client'
import App from './App'
import './style.css'
import './boot.css'
import './eva.css'
import './incident.css'
import './live.css'
import './dialogs.css'
// The Iruel incident begins at once, so its fonts cannot wait until they are first used.
for (const font of ["16px 'League Gothic'", '16px VT323', "700 16px 'Barlow Condensed'"])
  void document.fonts.load(font)
createRoot(document.getElementById('root')!).render(<App />)
