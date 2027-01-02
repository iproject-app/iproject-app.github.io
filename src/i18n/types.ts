export type Language = 'en' | 'pt';

export const SUPPORTED_LANGUAGES: readonly Language[] = ['en', 'pt'];

/**
 * Flat dictionary keyed by dot-namespaced strings. The `en` dictionary defines
 * the canonical key set; all other dictionaries must satisfy the same shape
 * (enforced by `Translations` below).
 */
export interface Translations {
  'home.userId': string;
  'save.invalid': string;
  'save.conflict': string;
  'save.unauthorized': string;
  'save.forbidden': string;
  'save.failed': string;
  'save.reload': string;
  'save.discardWarning': string;
  'save.login': string;
  'save.loginWarning': string;

  'nav.logout': string;
  'nav.languageLabel': string;

  'home.welcome': string;
  'home.projects': string;
  'home.loadingProjects': string;
  'home.errorLoadingProjects': string;
  'home.noProjects': string;
  'home.expenses': string;
  'home.total': string;
  'home.newProject': string;
  'home.newProjectTitle': string;
  'home.newProjectName': string;
  'home.newProjectNameHint': string;
  'home.newProjectCreate': string;
  'home.creating': string;

  'settings.tabGeneral': string;
  'general.name': string;
  'general.slug': string;
  'general.slugHint': string;
  'general.dangerZone': string;
  'general.deleteProject': string;
  'general.deleteProjectHint': string;
  'general.deleteConfirm': string;
  'general.deleteConfirmYes': string;
  'general.deleting': string;

  'project.backToList': string;
  'project.entriesCountSingular': string;
  'project.entriesCountPlural': string;
  'project.loading': string;
  'project.errorLoading': string;
  'project.noEntries': string;

  'add.title': string;
  'add.hint': string;
  'add.expand': string;
  'add.collapse': string;
  'add.clear': string;
  'add.saving': string;
  'add.submit': string;

  'edit.title': string;
  'edit.save': string;
  'edit.cancel': string;
  'edit.delete': string;
  'edit.confirmDelete': string;
  'edit.deleting': string;
  'edit.close': string;

  'move.project': string;
  'move.new': string;
  'move.newName': string;
  'move.nameNeeded': string;
  'move.save': string;
  'move.stopsBill': string;
  'move.stopsContract': string;
  'move.takesOne': string;
  'move.takesMany': string;
  'move.projectFailed': string;
  'move.saved': string;
  'move.notMoved': string;
  'move.divided': string;
  'move.dividedUnknown': string;
  'move.receipt': string;
  'move.forbidden': string;
  'move.gone': string;
  'move.stale': string;
  'move.failed': string;

  'detail.title': string;
  'detail.edit': string;
  'detail.payer': string;
  'detail.payee': string;
  'detail.dash': string;
  'detail.confirmDeleteTitle': string;
  'detail.confirmDeleteBody': string;
  'detail.confirmDeleteYes': string;

  'receipt.dropPrompt': string;
  'receipt.tapToPick': string;
  'receipt.aiHint': string;
  'receipt.processing': string;
  'receipt.attached': string;
  'receipt.duplicateAttached': string;
  'receipt.replaceHint': string;
  'receipt.errorPrefix': string;
  'receipt.viewing': string;
  'receipt.viewError': string;
  'receipt.openOriginal': string;
  'receipt.pdfFallback': string;

  'billing.outstanding': string;
  'billing.linkedToBill': string;
  'billing.linkToBill': string;
  'billing.noLinkedBill': string;
  'billing.noBillsToLink': string;

  'summary.totalSpent': string;
  'summary.contract': string;
  'summary.byCategory': string;
  'summary.byPayer': string;
  'summary.paidOnLabel': string;
  'summary.unknownPayer': string;

  'contacts.title': string;
  'contacts.button': string;
  'contacts.add': string;
  'contacts.name': string;
  'contacts.role': string;
  'contacts.aliases': string;
  'contacts.aliasesHint': string;
  'contacts.empty': string;
  'contacts.deleteContact': string;
  'contacts.normalizeButtonOne': string;
  'contacts.normalizeButtonMany': string;
  'contacts.normalizeAllUp': string;
  'contacts.normalizeConfirm': string;
  'contacts.normalizeYes': string;
  'contacts.normalizing': string;
  'contacts.normalizeHint': string;

  'settings.title': string;
  'settings.button': string;
  'settings.tabContacts': string;
  'settings.tabContract': string;
  'settings.tabPlans': string;
  'settings.placeholderPlans': string;

  'contract.amount': string;
  'contract.upfront': string;
  'contract.upfrontHint': string;
  'contract.startDate': string;
  'contract.weeks': string;
  'contract.weeklyAmount': string;
  'contract.scheduleTitle': string;
  'contract.upfrontRow': string;
  'contract.weekRow': string;
  'contract.approveAria': string;
  'contract.notConfigured': string;
  'contract.nextPayment': string;
  'contract.allComplete': string;
  'contract.paymentsRemaining': string;

  'filter.label': string;
  'filter.all': string;
  'filter.payments': string;
  'filter.bills': string;
  'filter.payerLabel': string;
  'filter.categoryLabel': string;
  'filter.allPayers': string;
  'filter.allCategories': string;
  'filter.clear': string;

  'payee.paidTo': string;
  'payee.paidToAnyone': string;
  'payee.find': string;
  'payee.noMatch': string;
  'payee.onePayment': string;
  'payee.payments': string;
  'payee.oneBill': string;
  'payee.bills': string;
  'payee.range': string;
  'payee.weeksLabel': string;
  'payee.notPaid': string;
  'payee.noneMissed': string;
  'payee.missedOne': string;
  'payee.missedMany': string;

  'fields.date': string;
  'fields.category': string;
  'fields.payer': string;
  'fields.payerHint': string;
  'fields.payee': string;
  'fields.description': string;
  'fields.amount': string;
  'fields.currency': string;
  'fields.markAsBill': string;

  'errors.amountPositive': string;
  'errors.payeeRequired': string;
  'errors.dateRequired': string;
  'errors.saveFailed': string;

  'table.date': string;
  'table.category': string;
  'table.payerToPayee': string;
  'table.description': string;
  'table.amount': string;

  'badge.bill': string;
  'receiptLink.label': string;

  'nav.projects': string;
  'nav.inbox': string;
  'nav.inboxCount': string;
  'inbox.title': string;
  'inbox.subtitle': string;
  'inbox.drop': string;
  'inbox.dropHint': string;
  'inbox.loading': string;
  'inbox.offline': string;
  'inbox.unavailable': string;
  'inbox.reading': string;
  'inbox.needsLook': string;
  'inbox.ready': string;
  'inbox.saveReadyOne': string;
  'inbox.saveReadyMany': string;
  'inbox.saveReadyOneTotal': string;
  'inbox.saveReadyManyTotal': string;
  'inbox.saving': string;
  'inbox.emptyTitle': string;
  'inbox.emptyBody': string;
  'inbox.open': string;
  'inbox.projectFor': string;
  'inbox.pickProject': string;
  'inbox.noPayee': string;
  'inbox.noAmount': string;
  'inbox.noDate': string;
  'inbox.bill': string;
  'upload.unsupported': string;
  'upload.tooLarge': string;
  'upload.full': string;
  'upload.failed': string;
  'upload.retry': string;
  'upload.dismiss': string;
  'issue.entered': string;
  'issue.maybeEntered': string;
  'issue.copy': string;
  'issue.maybeCopy': string;
  'issue.missing': string;
  'issue.date': string;
  'issue.order': string;
  'issue.quote': string;
  'issue.invoice': string;
  'issue.items': string;
  'issue.firstPayment': string;
  'issue.failed': string;
  'review.back': string;
  'review.position': string;
  'review.previous': string;
  'review.next': string;
  'review.ready': string;
  'review.gone': string;
  'review.project': string;
  'review.paidTo': string;
  'review.paidBy': string;
  'review.save': string;
  'review.saveNext': string;
  'review.discard': string;
  'review.openPdf': string;
  'review.receiptAlt': string;
  'ask.enteredTitle': string;
  'ask.copyTitle': string;
  'ask.maybeTitle': string;
  'ask.reason.id': string;
  'ask.reason.file': string;
  'ask.reason.noId': string;
  'ask.reason.similarId': string;
  'ask.thisReceipt': string;
  'ask.inProject': string;
  'ask.otherReceipt': string;
  'ask.transactionId': string;
  'ask.endsIn': string;
  'ask.noneShown': string;
  'ask.discardCopy': string;
  'ask.discardCopyHint': string;
  'ask.keepBoth': string;
  'ask.keepBothHint': string;
  'ask.missingTitle': string;
  'ask.missingBody': string;
  'ask.dateTitle': string;
  'ask.dateBody': string;
  'ask.paidTitle': string;
  'ask.itemsBody': string;
  'ask.paidYes': string;
  'ask.paidNo': string;
  'ask.paidNoHint': string;
  'ask.projectTitle': string;
  'ask.projectBody': string;
  'ask.checkingTitle': string;
  'ask.checkingBody': string;
  'ask.failedTitle': string;
  'ask.failedBody': string;
  'notice.savedOne': string;
  'notice.savedMany': string;
  'notice.someLeft': string;
  'notice.discarded': string;
  'notice.undo': string;
  'notice.entryChanged': string;
  'notice.error': string;

  'notfound.code': string;
  'notfound.title': string;
  'notfound.body': string;
  'notfound.back': string;
}

export type TranslationKey = keyof Translations;
