import type { UiStrings } from "./i18n.ts";

type Text = (s: UiStrings) => string;

// Localized text of `web/index.html` by element ID. The page ships the Japanese values, and
// `applyLanguageUI` writes the same entries in the selected language. Entries for elements that
// also change during play hold their initial state.
export const STATIC_TEXT: Record<string, Text> = {
  headerTitle: (s) => s.headerTitle,
  statusLabelPrefix: (s) => s.statusLabelPrefix,
  clearNextBtnLabel: (s) => s.nextPuzzleBtn,
  clearShareBtnLabel: (s) => s.clearShareBtn,
  loadingText: (s) => s.loadingBoard,
  ruleColor: (s) => s.ruleColor,
  ruleLine: (s) => s.ruleLine,
  ruleNoTouch: (s) => s.ruleNoTouch,
  hintBtnLabel: (s) => s.hintBtn,
  hintLimitLabel: (s) => s.hintLimit,
  explainLastBtnLabel: (s) => s.explainLastBtn,
  newPuzzleBtnLabel: (s) => s.newPuzzleBtn,
  hintCloseBtn: (s) => s.hintCloseBtn,
  aboutBtn: (s) => s.footerAbout,
  footerBlogLink: (s) => s.footerBlog,
  footerSitesLink: (s) => s.footerSites,
  footerGithubLabel: (s) => s.footerGithub,
  langToggleBtn: (s) => s.footerLangToggle,

  tutorialTitle: (s) => s.tutorialTitle,
  tutorialNote: (s) => s.tutorialNote,
  tutorialLogicGuideBtn: (s) => s.openLogicGuideBtn,
  closeTutorialBtn: (s) => s.tutorialStartBtn,

  menuTitle: (s) => s.menuTitle,
  menuShareBtnLabel: (s) => s.sharePuzzleBtn,
  menuProofBtn: (s) => s.menuProofBtn,
  menuThemeBtn: (s) => s.menuThemeLabel(s.themeLabels.pastel),
  menuPatternBtn: (s) => s.menuPatternLabel(false),
  autoAssistMenuTitle: (s) => s.autoAssistTitle,
  autoExcludeToggleLabel: (s) => s.autoExcludeLabel,
  autoExcludeToggleDesc: (s) => s.autoExcludeDesc,
  autoPlaceToggleLabel: (s) => s.autoPlaceLabel,
  autoPlaceToggleDesc: (s) => s.autoPlaceDesc,
  menuLangBtn: (s) => s.menuLangLabel,
  menuGithubLabel: (s) => s.menuGithubLabel,
  menuAboutBtn: (s) => s.menuAboutBtn,
  menuCloseBtn: (s) => s.closeBtn,

  aboutTitle: (s) => s.aboutTitle,
  aboutP1: (s) => s.aboutP1,
  aboutP3: (s) => s.aboutP3,
  aboutBlogLabel: (s) => s.footerBlog,
  aboutGithubLabel: (s) => s.aboutGithubLabel,
  aboutSitesLink: (s) => s.aboutSitesLabel,
  aboutPortfolioLink: (s) => s.aboutPortfolioLabel,
  aboutCloseBtn: (s) => s.closeBtn,

  statsClearedLabel: (s) => s.statsCleared,
  statsStreakLabel: (s) => s.statsStreak,
  statsBestStreakLabel: (s) => s.statsBestStreak,
  statsLevelsTitle: (s) => s.statsLevelsTitle,
  statsLv1Label: (s) => s.statsLvLabels[0],
  statsLv2Label: (s) => s.statsLvLabels[1],
  statsLv3Label: (s) => s.statsLvLabels[2],
  statsLv4Label: (s) => s.statsLvLabels[3],
  statsLv5Label: (s) => s.statsLvLabels[4],
  openLogicGuideBtn: (s) => s.openLogicGuideBtn,
  statsNote: (s) => s.statsNote,
  exportBtn: (s) => s.exportBtn,
  importBtn: (s) => s.importBtn,
  statsCloseBtn: (s) => s.closeBtn,

  guideTitle: (s) => s.guideTitle,
  guideIntro: (s) => s.guideIntro,
  hallTitle: (s) => s.hallTitle,
  hallProofLinkLabel: (s) => s.hallProofLinkLabel,
  logicGuideBackBtn: (s) => s.guideBackBtn,
  logicGuideCloseBtn: (s) => s.closeBtn,

  confirmCancelBtn: (s) => s.confirmCancelBtn,
  proofTitle: (s) => s.proofTitle,
  proofGithubLabel: (s) => s.proofGithubLabel,
  proofCloseBtn: (s) => s.closeBtn,
};

export const STATIC_HTML: Record<string, Text> = {
  tutorialList: (s) =>
    s.tutorialItems
      .map(
        (item) =>
          `<li><span class="howto-mark ${item.cls}">${item.mark}</span><span>${item.html}</span></li>`,
      )
      .join(""),
  aboutP2: (s) => s.aboutP2Html,
  hallText: (s) => s.hallTextHtml,
};

export const STATIC_ATTRIBUTES: readonly (readonly [id: string, attribute: string, text: Text])[] = [
  ["retryBtn", "title", (s) => s.retryTitle],
  ["retryBtn", "aria-label", (s) => s.retryTitle],
  ["undoBtn", "title", (s) => s.undoTitle],
  ["undoBtn", "aria-label", (s) => s.undoTitle],
  ["redoBtn", "title", (s) => s.redoTitle],
  ["redoBtn", "aria-label", (s) => s.redoTitle],
  ["helpBtn", "title", (s) => s.helpTitle],
  ["helpBtn", "aria-label", (s) => s.helpTitle],
  ["menuBtn", "title", (s) => s.menuTitle],
  ["menuBtn", "aria-label", (s) => s.menuTitle],
  ["remainingPill", "aria-label", (s) => s.remainingAria],
  ["livesPill", "aria-label", (s) => s.livesAria],
  ["scorePillBtn", "title", (s) => s.scoreTitle],
  ["scorePillBtn", "aria-label", (s) => s.scoreAria],
  ["difficultyTabs", "aria-label", (s) => s.diffAria],
  ["board", "aria-label", (s) => s.boardAria],
  ["rulesStrip", "aria-label", (s) => s.rulesAria],
  ["explainLastBtn", "title", (s) => s.explainLastTitle],
  ["explainLastBtn", "aria-label", (s) => s.explainLastTitle],
  ["autoAssistBtn", "title", (s) => s.autoAssistButtonTitle],
  ["footerBlogLink", "href", (s) => s.blogUrl],
  ["aboutBlogLink", "href", (s) => s.blogUrl],
  ["aboutPortfolioLink", "href", (s) => s.portfolioUrl],
  ["aboutAuthorLinks", "aria-label", (s) => s.aboutAuthorLinksAria],
];
