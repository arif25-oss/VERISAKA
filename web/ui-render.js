/**
 * Titik masuk modular perender tampilan Web VERISAKA (ES Modules murni tanpa build step).
 * Seluruh node DOM dibuat aman melalui document.createElement & textContent (tanpa innerHTML).
 */
export { renderDashboardView } from "./js/views/dashboard-view.js";
export {
  patchQuestionnaireSelection,
  renderQuestionnaireView
} from "./js/views/questionnaire-view.js";
export { renderResultView } from "./js/views/result-view.js";
export {
  renderAdminRecapPrintSheet,
  renderAdminView
} from "./js/views/admin-view.js";
