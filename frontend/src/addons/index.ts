import { TnacInfoTip } from "./info-tip";
import { TnacDocumentationPanel } from "./documentation";
import { TnacComplianceReportPanel } from "./compliance-report";
import { initSidebarSubmenuEnhancer } from "./sidebar-enhancer";
import "./web-admins";
import "./theme-runtime";
import "./alerts";
import "./overview-dashboard";
import "./config-backups";

const g = globalThis as Record<string, unknown>;
g.TnacInfoTip = TnacInfoTip;
g.TnacDocumentationPanel = TnacDocumentationPanel;
g.TnacComplianceReportPanel = TnacComplianceReportPanel;
initSidebarSubmenuEnhancer();
