import '@core/i18n';
import { CreatorStudioApp } from './CreatorStudioApp';
import { installCreatorStudioBridge } from './studioHost';
import './creatorUi.css';
import './styles.css';
import './creatorLuminaDesign.css';
import './creatorLuminaChrome.css';
import './creatorLuminaMenu.css';
import './creatorLuminaPreview.css';
import './creatorLuminaTimeline.css';
import './creatorLuminaAi.css';
import './creatorLuminaWorkflow.css';
import './creatorLuminaInspector.css';

installCreatorStudioBridge();

export { CreatorStudioApp };
