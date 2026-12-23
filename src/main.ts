import { escapeHtml, safeColor, validGameSnapshot } from './safeMarkup.ts'
import { decodeBlobbenSave, validOfflineBlobbenState } from './blobben-save.ts'
import './style.css'
import { isStandaloneApp, loadInitialTheme, saveWebAppTheme, type AppTheme } from './themePreference.ts'
import { appLanguage, setAppLanguage, startLocalization } from './localization.ts'
import { applyBusfahrerState, getBusfahrerState, mountBusfahrer, restartBusfahrerGame, type BusfahrerGameState } from './busfahrer.ts'
import { applyKlatschenState, getKlatschenState, mountKlatschen, restartKlatschenGame, type KlatschenGameState, type KlatschenPlayer } from './games/klatschen/KlatschenGame.ts'
import { defaultKlatschenCardCount, klatschenCardGroups } from './games/klatschen/klatschenCards.ts'
import { readLocalProfileStore, saveLocalProfileStore, type ProfileStore, type StoredProfile } from './localProfileStore.ts'
import { chooseRandomAvatar, lobbyAvatarChoices } from './avatar-selection.ts'
import { avatarColor, avatarDisplaySource, avatarOptions, avatarSource, avatarVisualMarkup, visibleAvatarId, visibleAvatarOptions } from './profiles.ts'
import { getSoundSettings, playActionSound, playSound, setSoundEffectsEnabled, setSoundEffectsVolume } from './audio/audioManager.ts'
import {
  createOnlineGroup,
  createHybridGroup,
  claimOnlineSlot,
  fetchOnlineInvitation,
  takeOfflineGame,
  transferOnlineToOffline,
  fetchGroupSnapshot,
  getSession,
  inviteUrl,
  joinOnlineGroup,
  leaveOnlineGroup,
  loadRemoteProfile,
  onAuthChanged,
  onlineAvailable,
  removeOnlineMember,
  saveRemoteProfile,
  signInAsGuest,
  signOut,
  subscribeToGroup,
  updateOnlineGameState,
  type OnlineGroup,
  type OnlineMember,
  type OnlineSlot,
  type OnlineInvitation,
} from './online.ts'
import type { Session } from '@supabase/supabase-js'
import './subpage-theme.css'
import './green-theme.css'
import './blobben-settings-button.css'
import './blobben-header-alignment.css'
import './green-busfahrer-selection.css'
import './green-player-selection-avatar.css'
import './player-reorder.css'
import './aurora-theme.css'
import './aurora-landscape.css'
import './tv.css'
import './header-icons.css'
import './lobby-resume.css'
import { headerIcon } from './headerIcons.ts'
import { installTvNavigation, isTvBrowser } from './tvNavigation.ts'
import { installAppUpdates } from './appUpdates.ts'
import { installAuroraFeedback } from './auroraFeedback.ts'
import { bindPlayerReordering } from './player-reorder.ts'
import busfahrerGameImage from './assets/spielbild icons/blobb-fahrer-cover-clean.png'
import busfahrerGameImageNeon from './assets/spielbild icons/blobb-fahrer-cover-neon-chroma-v4.png'
import busfahrerHomeImageGreen from './assets/busfahrer bild/Tealstraße mit gelbem BLOBB-Bus.png'
import blobbenGameImage from './assets/spielbild icons/blobben-cover-light-orange-brown-contours-v51.png'
import blobbenGameImageNeon from './assets/spielbild icons/blobben-cover-neon-exclamation-v42.png'
import blobbenGameImageNeonNew from './assets/blobben bild/Fröhlicher Glibber-Maskottchen-Iconbogen.png'
import blobbenHomeImageGreen from './assets/blobben bild/blobben_1089x1445.png'
import busfahrerGameImageNeonNew from './assets/busfahrer bild/Glänzender Blobby-Fahrer-Bus.png'
import heroLogo from './assets/überschrift/blobba-logo-clean-outlined.png'
import heroLogoNeon from './assets/überschrift/blobba-logo-neon-original.png'
import heroLogoNeonMobile from './assets/überschrift/blobba-logo-neon-mobile.png'
import heroLogoNeonNew from './assets/überschrift bild/2ebf5e57-5e17-4282-ab95-d4ab0df2624c.png'
import heroLogoGreenTest from './assets/überschrift bild/74c61f57-a1fb-48b6-aef8-5bba37f93b4d.png'
import blobbenHeadingImage from './assets/blobben bild/Glossy 3D-Bubble-Schriftzug BLOBBEN.png'
import busfahrerHomeImagePortrait from './assets/home-mobile/BLOBB-FAHRER_576w.webp'
import blobbenHomeImagePortrait from './assets/home-mobile/BLOBBEN_576w.webp'
import heroLogoGreenPortrait from './assets/home-mobile/BLOBBA_Schriftzug_832w.webp'
import auroraOcti from './assets/aurora/octi.webp'
import auroraBus from './assets/aurora/busfahrer.webp'
import auroraBusSmall from './assets/aurora/busfahrer-mobile.webp'
import auroraBlobben from './assets/aurora/blobben.webp'
import auroraBlobbenSmall from './assets/aurora/blobben-mobile.webp'


const HOME_ART_PORTRAIT_MEDIA = '(max-width: 430px) and (orientation: portrait)'

function homePortraitSource(src: string) {
  return `<source media="${HOME_ART_PORTRAIT_MEDIA}" type="image/webp" srcset="${src}">`
}

function homeTileImage(src: string, portraitSrc?: string) {
  const img = `<img class="busfahrer-button-image" src="${src}" alt="">`
  return portraitSrc ? `<picture class="home-tile-picture">${homePortraitSource(portraitSrc)}${img}</picture>` : img
}

const app = document.querySelector<HTMLDivElement>('#app')!
startLocalization()
installAuroraFeedback()
installTvNavigation(app)

document.addEventListener('contextmenu', (event) => {
  const target = event.target instanceof Element ? event.target : null
  if (!target?.closest('input, textarea, select, [contenteditable="true"]')) event.preventDefault()
})

document.addEventListener('dragstart', (event) => {
  if (event.target instanceof Element && event.target.closest('#app')) event.preventDefault()
})

document.addEventListener('click', async (event) => {
  const target = event.target instanceof Element ? event.target : null
  const navButton = target?.closest<HTMLButtonElement>('[data-action="back"], [data-action="restart"], [data-klatschen-action="restart"], [data-klatschen-action="exit"]')
  const game = navButton?.closest('#busfahrer-game, #klatschen-game')
  if (!navButton || !game || isPageTransitionRunning) return
  event.preventDefault()
  event.stopImmediatePropagation()
  const isExit = navButton.dataset.action === 'back' || navButton.dataset.klatschenAction === 'exit'
  const targetHash = activeGame === 'busfahrer' ? `${activeGame}-${setupMode}` : `${activeGame}-menu`
  if (isExit && navButton.classList.contains('header-icon-button')) {
    showGameExitMenu(navButton)
    return
  }
  if (appTheme === 'green' || appTheme === 'aurora') {
    showGameLeaveConfirmation(navButton, isExit, targetHash)
    return
  }
  if (isExit) { await returnToGameSelection(); return }
  if (activeGame === 'klatschen') {
    restartBlobbenInPlace()
    return
  }
  playSound('ui-back')
  if (setupMode === 'online' && onlineGroup.groupId && !await leaveCurrentOnlineGroup()) return
  void navigateWithHorizontalSlide(targetHash, 'back')
}, true)

/** Exit only the active round, not the game's player-selection screen. */
async function returnToGameSelection() {
  const game = activeGame
  const mode = setupMode
  playSound('ui-back')
  if (mode === 'online' && onlineGroup.groupId && !await leaveCurrentOnlineGroup()) return
  if (game === 'klatschen' && mode === 'offline') {
    // Keep the latest roster and earlier resume behavior, but do not cover
    // the lobby with a resume prompt immediately after an explicit exit.
    const state = getKlatschenState()
    saveBlobbenGame(state, true)
    players = rosterFromBlobbenState(state)
    skipBlobbenResumePromptOnce = true
  } else if (game === 'busfahrer' && mode === 'offline') {
    const state = getBusfahrerState()
    saveBusfahrerGame(state)
    players = rosterFromSavedPlayers(state.gamePlayers)
  }
  activeOnlineModal = null
  void navigateWithHorizontalSlide(`${game}-${mode}`, 'back')
}

function showGameLeaveConfirmation(trigger: HTMLButtonElement, isExit: boolean, targetHash: string) {
  if (app.querySelector('.game-leave-backdrop')) return
  playSound('ui-click')
  const backdrop = document.createElement('div')
  backdrop.className = 'game-leave-backdrop'
  backdrop.innerHTML = `<section class="game-leave-dialog" role="dialog" aria-modal="true" aria-labelledby="game-leave-title" aria-describedby="game-leave-description">
    <h2 id="game-leave-title">${isExit ? 'Spiel beenden?' : 'Spiel neu starten?'}</h2>
    <p id="game-leave-description">${isExit ? 'Möchtest du das Spiel wirklich beenden?' : 'Möchtest du das Spiel wirklich neu starten?'}</p>
    <div class="game-leave-actions"><button type="button" class="game-button" data-leave-cancel>Nein</button><button type="button" class="game-button primary" data-leave-confirm>Ja</button></div>
  </section>`
  app.append(backdrop)
  const cancel = backdrop.querySelector<HTMLButtonElement>('[data-leave-cancel]')!
  const confirm = backdrop.querySelector<HTMLButtonElement>('[data-leave-confirm]')!
  const close = () => { backdrop.remove(); if (trigger.isConnected) trigger.focus({ preventScroll: true }) }
  cancel.addEventListener('click', () => { playSound('ui-back'); close() })
  confirm.addEventListener('click', async () => {
    backdrop.remove()
    if (isExit) { await returnToGameSelection(); return }
    if (activeGame === 'klatschen') {
      restartBlobbenInPlace()
      return
    }
    playSound('ui-back')
    if (setupMode === 'online' && onlineGroup.groupId && !await leaveCurrentOnlineGroup()) return
    void navigateWithHorizontalSlide(targetHash, 'back')
  })
  backdrop.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') { event.preventDefault(); close() }
    if (event.key === 'Tab') {
      event.preventDefault()
      ;(document.activeElement === cancel ? confirm : cancel).focus()
    }
  })
  cancel.focus({ preventScroll: true })
}

function showGameExitMenu(trigger: HTMLButtonElement) {
  if (app.querySelector('.game-leave-backdrop')) return
  playSound('ui-click')
  const backdrop = document.createElement('div')
  backdrop.className = 'game-leave-backdrop blobben-game-menu game-exit-menu'
  const restartDisabled = setupMode === 'online' && Boolean(onlineGroup.groupId) && !onlineGroup.isHost
  backdrop.innerHTML = `<section class="game-leave-dialog" role="dialog" aria-modal="true" aria-labelledby="blobben-exit-title">
    <h2 id="blobben-exit-title">Was möchtest du tun?</h2>
    <div class="blobben-menu-actions"><button type="button" class="game-button" data-blobben-exit>Spiel beenden</button><button type="button" class="game-button primary" data-blobben-restart ${restartDisabled ? 'disabled' : ''}>Neu starten</button><button type="button" class="game-button" data-blobben-cancel>Abbrechen</button></div>
    ${restartDisabled ? '<p class="blobben-menu-hint">Nur der Host kann das Online-Spiel neu starten.</p>' : ''}
  </section>`
  app.append(backdrop)
  const close = () => { backdrop.remove(); if (trigger.isConnected) trigger.focus({ preventScroll: true }) }
  backdrop.querySelector<HTMLButtonElement>('[data-blobben-cancel]')!.addEventListener('click', close)
  backdrop.querySelector<HTMLButtonElement>('[data-blobben-restart]')!.addEventListener('click', () => {
    backdrop.remove()
    if (activeGame === 'klatschen') restartBlobbenInPlace()
    else if (setupMode === 'offline') restartBusfahrerGame()
    else void returnToGameSelection()
  })
  backdrop.querySelector<HTMLButtonElement>('[data-blobben-exit]')!.addEventListener('click', () => { backdrop.remove(); void returnToGameSelection() })
  backdrop.addEventListener('keydown', (event) => { if (event.key === 'Escape') { event.preventDefault(); close() } else trapBlobbenMenuFocus(event, backdrop) })
  backdrop.querySelector<HTMLButtonElement>('[data-blobben-cancel]')!.focus({ preventScroll: true })
}

function trapBlobbenMenuFocus(event: KeyboardEvent, backdrop: HTMLElement) {
  if (event.key !== 'Tab') return
  const controls = [...backdrop.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled)')]
  if (!controls.length) return
  const first = controls[0]!
  const last = controls[controls.length - 1]!
  if (event.shiftKey && (document.activeElement === first || !backdrop.contains(document.activeElement))) { event.preventDefault(); last.focus() }
  else if (!event.shiftKey && (document.activeElement === last || !backdrop.contains(document.activeElement))) { event.preventDefault(); first.focus() }
}

function usedCardReviewSettingMarkup(checked: boolean, attribute: 'data-blobben-used-review' | 'data-menu-used-review') {
  return `<label class="blobben-used-card-setting"><span><strong>Abfrage genutzter Aktionskarten</strong><small>Nach jedem Spielerzug fragen, ob gehaltene Karten bereits benutzt wurden.</small></span><input type="checkbox" ${attribute} ${checked ? 'checked' : ''}><i aria-hidden="true"></i></label>`
}

function hybridSlotButton(player: OnlineSlot, attribute: 'data-hybrid-host-slot' | 'data-hybrid-offline-slot' | 'data-hybrid-disconnect-slot' | 'data-claim-online-slot', caption: string, disabled = false) {
  const source = avatarDisplaySource(player.avatar, setupMode === 'online')
  const avatar = source
    ? `<img src="${escapeHtml(source)}" alt="">`
    : '<span aria-hidden="true">●</span>'
  return `<button class="game-button hybrid-slot" type="button" ${attribute}="${escapeHtml(player.id)}" ${disabled ? 'disabled' : ''}>
    <span class="hybrid-slot-avatar" style="--slot-avatar-color:${safeColor(player.avatarColor)}">${avatar}</span>
    <span class="hybrid-slot-text"><strong>${escapeHtml(player.name)}</strong><small>${escapeHtml(caption)}</small></span>
    <span class="hybrid-slot-arrow" aria-hidden="true">›</span>
  </button>`
}

async function ensureGuestSession() {
  if (!currentUser()) {
    // Suppress unrelated auth-event rerenders while binding the active game.
    const wasSubmitting = authSubmitting
    authSubmitting = true
    try { authSession = await signInAsGuest() }
    finally { authSubmitting = wasSubmitting }
  }
  const user = currentUser()
  if (!user) throw new Error('Gastzugang konnte nicht gestartet werden.')
  return user
}

async function moveCurrentBlobbenOnline(slotId: string) {
  if (onlineSwitching || onlineGroup.groupId || setupMode !== 'offline' || !onlineAvailable()) return
  if (!authStateLoaded) throw new Error('Gastzugang wird noch vorbereitet. Bitte versuche es gleich erneut.')
  const state = getKlatschenState()
  state.players.forEach((player) => {
    const original = avatarOptions.find((option) => option.src === player.avatar)
    const shown = original && visibleAvatarId(original.id)
    if (shown) player.avatar = avatarSource(shown)
  })
  const slot = state.players.find((player) => player.id === slotId)
  if (!slot || state.phase === 'finished' || state.deck.includes('hidden')) throw new Error('Dieser Spielstand kann nicht online übernommen werden.')
  onlineSwitching = true
  let created: OnlineGroup | null = null
  let userId: string | null = null
  try {
    const user = await ensureGuestSession()
    userId = user.id
    const avatarId = avatarOptions.find((option) => option.src === slot.avatar)?.id ?? null
    created = await createHybridGroup(state, slot.name, avatarId, slotId)
    const snapshot = await fetchGroupSnapshot(created.id)
    if (!app.querySelector('#klatschen-game') || window.location.hash !== '#klatschen') throw new Error('Das Spiel ist nicht mehr geöffnet.')
    setupMode = 'online'
    activeGame = 'klatschen'
    applyOnlineSnapshot(snapshot.group, snapshot.members, false)
    subscribeCurrentGroup()
    // The full offline state is now server-authoritative. Remove the old local
    // save only after the new private room has been verified.
    try { localStorage.removeItem(BLOBBEN_SAVE_KEY) } catch { /* The online room is still authoritative. */ }
    resumeBlobbenState = null
    closeBlobbenMenu()
    onlineSwitching = false
    renderPage()
    playSound('ui-confirm')
    showBlobbenSettingsMenu('invite')
  } catch (error) {
    // If creating succeeded but switching failed, don't leave an orphan room.
    if (created && userId && onlineGroup.groupId !== created.id) {
      try { await leaveOnlineGroup(created.id, userId) } catch { /* retry remains available */ }
    }
    throw error
  } finally { onlineSwitching = false }
}

function showBlobbenSettingsMenu(initialView: 'menu' | 'invite' = 'menu') {
  if (setupMode === 'online' && onlineGroup.groupId && onlineActionsLocked()) {
    showHybridNotice('Der Spielstand wird synchronisiert. Bitte warte kurz.')
    return
  }
  if (app.querySelector('.blobben-settings-backdrop')) return
  const game = app.querySelector<HTMLElement>('#klatschen-game')
  if (!game) return
  const trigger = game.querySelector<HTMLButtonElement>('[data-klatschen-action="settings"]')
  const backdrop = document.createElement('div')
  backdrop.className = 'game-leave-backdrop blobben-game-menu blobben-settings-backdrop'
  let view: 'menu' | 'players' | 'online-switch' | 'offline-switch' | 'invite' | 'disconnect' = initialView
  let disconnectSlotId: string | null = null
  let disconnectBusy = false
  let draftPlayers: KlatschenPlayer[] = []
  let editingAvatarId: string | null = null
  let error = ''
  let draftUsedReview = localStorage.getItem('blobba-blobben-used-card-review') !== 'false'
  const isOnline = setupMode === 'online' && Boolean(onlineGroup.groupId)
  const close = () => { if (onlineSwitching || disconnectBusy) return; backdrop.remove(); (trigger?.isConnected ? trigger : game.querySelector<HTMLButtonElement>('[data-klatschen-action="settings"]'))?.focus({ preventScroll: true }) }
  const applyUsedReview = () => {
    localStorage.setItem('blobba-blobben-used-card-review', String(draftUsedReview))
    if (draftUsedReview) return
    const state = getKlatschenState()
    if (state.usedCardsReviewPending && (!isOnline || localPlayerIsCurrent(state))) {
      state.usedCardsReviewPending = false
      applyKlatschenState(state)
      if (isOnline && onlineGroup.groupId) queueOnlineState(state, 'playing')
      else saveBlobbenGame(state)
    }
  }
  const draw = () => {
    const previousScrollTop = backdrop.querySelector<HTMLElement>('.blobben-player-editor')?.scrollTop ?? 0
    let content = ''
    if (view === 'menu') {
      const transferAvailable = isOnline && onlineGroup.isHost && onlineGroup.status === 'playing'
      content = `<h2 id="blobben-settings-title">Einstellungen</h2><div class="blobben-menu-actions"><button type="button" class="game-button" data-menu-view="players">+ / − Spieler</button>
      ${isOnline ? `<button type="button" class="game-button" data-menu-view="invite">Mitspieler einladen</button>${transferAvailable ? '<button type="button" class="game-button" data-menu-view="offline-switch">Offline weiterspielen</button>' : ''}` : onlineAvailable() ? '<button type="button" class="game-button" data-menu-view="online-switch">Online weiterspielen</button>' : ''}
      ${appTheme !== 'aurora' && appTheme !== 'green' && (!isOnline || onlineGroup.isHost) ? '<button class="game-button" type="button" data-menu-restart>Neu starten</button>' : ''}
      ${usedCardReviewSettingMarkup(draftUsedReview, 'data-menu-used-review')}<button type="button" class="game-button primary" data-menu-apply>Übernehmen</button></div>`
    } else if (view === 'online-switch') {
      const state = getKlatschenState()
      content = `<h2 id="blobben-settings-title">Online weiterspielen</h2><p>Welcher Spieler bist du? Alle bereits gezogenen Karten, Regeln und Spieler bleiben erhalten. Dieses Handy spielt auch für alle noch nicht verbundenen Spieler.</p>
        <div class="hybrid-slot-list">${state.players.map((player) => hybridSlotButton(player, 'data-hybrid-host-slot', 'Das bin ich', onlineSwitching)).join('')}</div>
        ${error ? `<p class="blobben-menu-error" role="alert">${escapeHtml(error)}</p>` : ''}
        ${onlineSwitching ? '<p role="status">Spiel wird verbunden …</p>' : ''}
        <button class="game-button" type="button" data-menu-view="menu" ${onlineSwitching ? 'disabled' : ''}>Zurück</button>`
    } else if (view === 'offline-switch') {
      const state = getKlatschenState()
      const connected = state.players.filter((player) => onlineGroup.members.some((member) => memberSlotId(member) === player.id))
      content = `<h2 id="blobben-settings-title">Offline weiterspielen</h2><p>Auf welchem Handy soll es weitergehen? Nur dieses Gerät übernimmt das vollständige Spiel; auf allen anderen Geräten endet die Online-Partie.</p>
        <div class="hybrid-slot-list">${connected.map((player) => hybridSlotButton(player, 'data-hybrid-offline-slot', 'Auf diesem Handy weiterspielen', onlineSwitching)).join('')}</div>
        ${error ? `<p class="blobben-menu-error" role="alert">${escapeHtml(error)}</p>` : ''}
        ${onlineSwitching ? '<p role="status">Spiel wird übertragen …</p>' : ''}
        <button class="game-button" type="button" data-menu-view="menu" ${onlineSwitching ? 'disabled' : ''}>Zurück</button>`
    } else if (view === 'invite') {
      const state = getKlatschenState()
      const link = inviteUrl(onlineGroup.inviteCode, 'klatschen')
      const free = onlineGroup.isHybrid ? state.players.filter((player) => !onlineGroup.members.some((member) => memberSlotId(member) === player.id)) : []
      content = `<h2 id="blobben-settings-title">Mitspieler einladen</h2><p>Teile den Link. Eingeladene Spieler wählen ihren bereits vorhandenen, noch freien Spieler aus.</p>
        <input class="hybrid-invite-input" aria-label="Einladungslink" value="${escapeHtml(link)}" readonly>
        <div class="blobben-menu-actions"><button class="game-button primary" type="button" data-hybrid-copy-invite>Link kopieren</button><button class="game-button" type="button" data-hybrid-share-invite>Link teilen</button></div>
        <p class="blobben-menu-hint">${free.length ? `${free.length} freie Spieler: ${escapeHtml(free.map((p) => p.name).join(', '))}` : 'Alle Spieler sind bereits verbunden.'}</p>
        ${error ? `<p role="status">${escapeHtml(error)}</p>` : ''}
        <button class="game-button" type="button" data-menu-view="menu">Zurück</button>`
    } else if (view === 'disconnect' && isOnline) {
      const player = getKlatschenState().players.find(item => item.id === disconnectSlotId)
      content = `<h2 id="blobben-settings-title">Handy trennen?</h2><p>${escapeHtml(player?.name ?? 'Dieser Spieler')} bleibt in der Partie. Bis das Handy sich erneut verbindet, übernimmt der Host den Spieler und seine Karten.</p>
        ${error ? `<p class="blobben-menu-error" role="alert">${escapeHtml(error)}</p>` : ''}
        <div class="blobben-menu-actions"><button class="game-button primary" type="button" data-hybrid-disconnect-confirm ${disconnectBusy ? 'disabled' : ''}>Handy trennen</button><button class="game-button" type="button" data-menu-view="players" ${disconnectBusy ? 'disabled' : ''}>Abbrechen</button></div>`
    } else if (isOnline) {
      const current = getKlatschenState()
      content = `<h2 id="blobben-settings-title">Mitspieler</h2><div class="hybrid-slot-list">${current.players.map((player) => {
        const owner = onlineGroup.members.find((member) => memberSlotId(member) === player.id)
        const canDisconnect = onlineGroup.isHost && Boolean(owner && !owner.is_host && owner.user_id !== currentUser()?.id && onlineGroup.status === 'playing')
        return hybridSlotButton(player, 'data-hybrid-disconnect-slot', owner ? (canDisconnect ? 'Mit Handy verbunden · Trennen' : 'Mit Handy verbunden') : 'Noch frei · Host-Handy', !canDisconnect)
      }).join('')}</div>${error ? `<p class="blobben-menu-error" role="alert">${escapeHtml(error)}</p>` : ''}<div class="blobben-menu-actions"><button type="button" class="game-button primary" data-menu-view="invite">Mitspieler einladen</button><button type="button" class="game-button" data-menu-view="menu">Zurück</button></div>`
    } else {
      const current = getKlatschenState()
      const currentId = current.players[current.currentPlayerIndex]?.id
      const locked = current.phase === 'card' || current.detectiveReviewPending || current.usedCardsReviewPending
      const setupPlayers: SetupPlayer[] = draftPlayers.map((player) => ({ id: player.id, profileId: player.id, name: player.name, avatarId: avatarOptions.find((avatar) => avatar.src === player.avatar)?.id ?? null, avatar: player.avatar, avatarColor: player.avatarColor }))
      const editingPlayer = setupPlayers.find((player) => player.id === editingAvatarId)
      content = `<div class="busfahrer-page player-selection-page player-selection-blobben blobben-player-editor" role="dialog" aria-modal="true" aria-label="Spieler bearbeiten">${appTheme === 'aurora' ? '<h2 class="aurora-editor-wordmark">BLOBBEN</h2>' : `<img class="blobben-player-editor-logo" src="${blobbenHeadingImage}" alt="BLOBBEN">`}<div class="setup-panel setup-game-panel"><section class="offline-panel" aria-label="Offline-Spieler">${renderLobbyHeading('Spieler', setupPlayers.length)}${renderPlayerTable(setupPlayers, { editable: true, canRemove: true, inGame: true, lockedPlayerId: locked ? currentId : undefined, reorderLockedId: currentId, sortable: appTheme === 'green' || appTheme === 'aurora' })}<button class="game-button setup-add-player" type="button" data-menu-add>+ Spieler</button>${locked ? '<p class="blobben-menu-hint">Die Person, die gerade dran ist, kann nach ihrem Zug entfernt werden.</p>' : ''}${error ? `<p class="blobben-menu-error" role="alert">${escapeHtml(error)}</p>` : ''}<div class="blobben-menu-actions blobben-menu-actions-pair"><button type="button" class="game-button" data-menu-view="menu">Zurück</button><button type="button" class="game-button primary" data-menu-save-players>Übernehmen</button></div></section></div>${editingPlayer ? renderPlayerAvatarEditorMarkup(editingPlayer) : ''}</div>`
    }
    backdrop.innerHTML = view === 'players' && !isOnline ? content : `<section class="game-leave-dialog" role="dialog" aria-modal="true" aria-labelledby="blobben-settings-title">${content}</section>`
    const playerEditor = backdrop.querySelector<HTMLElement>('.blobben-player-editor')
    if (playerEditor) playerEditor.scrollTop = previousScrollTop
    bindPlayerReordering(backdrop, (ids) => { draftPlayers = ids.map((id) => draftPlayers.find((player) => player.id === id)!) })
  }
  backdrop.addEventListener('click', (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>('button')
    if (!button) return
    if (button.hasAttribute('data-menu-close')) { close(); return }
    if (button.hasAttribute('data-menu-apply')) { applyUsedReview(); close(); return }
    if (button.hasAttribute('data-menu-restart')) {
      close()
      showGameLeaveConfirmation(trigger ?? button, false, 'klatschen-menu')
      return
    }
    if (button.dataset.hybridDisconnectSlot !== undefined) {
      if (!onlineGroup.isHost || disconnectBusy) return
      disconnectSlotId = button.dataset.hybridDisconnectSlot
      error = ''
      view = 'disconnect'
      draw()
      return
    }
    if (button.hasAttribute('data-hybrid-disconnect-confirm')) {
      const groupId = onlineGroup.groupId
      const member = onlineGroup.members.find(item => memberSlotId(item) === disconnectSlotId)
      if (!groupId || !member || !onlineGroup.isHost || member.is_host || member.user_id === currentUser()?.id || onlineGroup.status !== 'playing' || disconnectBusy) {
        error = 'Dieses Handy ist nicht mehr verbunden.'
        view = 'players'
        draw()
        return
      }
      disconnectBusy = true
      draw()
      void (async () => {
        try {
          await onlineWriteQueue
          await removeOnlineMember(groupId, member.user_id)
          await refreshOnlineGroup()
          error = ''
          view = 'players'
        } catch (cause) {
          console.warn('[Online] Handy konnte nicht getrennt werden.', cause)
          error = 'Das Handy konnte nicht getrennt werden. Versuche es erneut.'
        } finally {
          disconnectBusy = false
          if (backdrop.isConnected) draw()
        }
      })()
      return
    }
    if (button.dataset.hybridHostSlot !== undefined) {
      if (onlineSwitching) return
      error = ''
      const task = moveCurrentBlobbenOnline(button.dataset.hybridHostSlot)
      draw()
      void task.catch((cause) => { error = cause instanceof Error ? cause.message : 'Das Spiel konnte nicht verbunden werden.'; if (backdrop.isConnected) draw() })
      return
    }
    if (button.dataset.hybridOfflineSlot !== undefined) {
      if (onlineSwitching || !onlineGroup.isHost || !onlineGroup.groupId) return
      const groupId = onlineGroup.groupId
      const slotId = button.dataset.hybridOfflineSlot
      error = ''
      onlineSwitching = true
      draw()
      void (async () => {
        try {
          await onlineWriteQueue
          await transferOnlineToOffline(groupId, slotId)
          onlineSwitching = false
          await refreshOnlineGroup()
        } catch (cause) {
          error = cause instanceof Error ? cause.message : 'Offline-Wechsel fehlgeschlagen.'
        } finally { onlineSwitching = false; if (backdrop.isConnected) draw() }
      })()
      return
    }
    if (button.hasAttribute('data-hybrid-copy-invite') || button.hasAttribute('data-hybrid-share-invite')) {
      const link = inviteUrl(onlineGroup.inviteCode, 'klatschen')
      void (async () => {
        try {
          if (button.hasAttribute('data-hybrid-share-invite') && navigator.share) await navigator.share({ title: 'Blobben', url: link })
          else { await navigator.clipboard.writeText(link); error = 'Einladungslink kopiert.' }
        } catch (cause) {
          if (!(cause instanceof DOMException && cause.name === 'AbortError')) error = 'Link markieren und manuell kopieren.'
        }
        if (backdrop.isConnected) draw()
      })()
      return
    }
    if (button.dataset.menuView) {
      view = button.dataset.menuView as typeof view
      if (view === 'players') draftPlayers = getKlatschenState().players.map((player, index) => ({ ...player, name: player.name.trim() || defaultPlayerName(index + 1) }))
      editingAvatarId = null
      error = ''
      draw(); return
    }
    if (button.dataset.removePlayer !== undefined) { draftPlayers = draftPlayers.filter((player) => player.id !== button.dataset.removePlayer); draw(); return }
    if (button.dataset.editPlayerAvatar !== undefined) { editingAvatarId = button.dataset.editPlayerAvatar; draw(); return }
    if (button.hasAttribute('data-close-player-avatar')) { editingAvatarId = null; draw(); return }
    if (button.dataset.playerAvatarId && editingAvatarId) {
      const player = draftPlayers.find((item) => item.id === editingAvatarId)
      if (player) { player.avatar = avatarSource(button.dataset.playerAvatarId); player.avatarColor = avatarColor(button.dataset.playerAvatarId) }
      editingAvatarId = null; draw(); return
    }
    if (button.hasAttribute('data-menu-add')) {
      const setup = createLocalPlayer(draftPlayers.length + 1, draftPlayers.map((player) => avatarOptions.find((avatar) => avatar.src === player.avatar)?.id ?? null))
      draftPlayers.push({ id: setup.profileId, name: setup.name, avatar: setup.avatar, avatarColor: setup.avatarColor, drinks: 0, heldCards: [], partnerIds: [], detectiveTask: null })
      draw()
      const editor = backdrop.querySelector<HTMLElement>('.blobben-player-editor')
      if (editor && appTheme === 'aurora' && window.matchMedia('(orientation: landscape)').matches) {
        revealPlayerActions(editor, editor.querySelector('[data-menu-save-players]'))
      }
      editor?.querySelectorAll<HTMLInputElement>('[data-player-entry]').item(draftPlayers.length - 1)?.focus()
      return
    }
    if (button.hasAttribute('data-menu-save-players')) {
      const state = getKlatschenState()
      const oldPlayers = state.players
      const oldCurrent = oldPlayers[state.currentPlayerIndex]!
      const remainingIds = new Set(draftPlayers.map((player) => player.id))
      const nextId = remainingIds.has(oldCurrent.id) ? oldCurrent.id : oldPlayers.slice(state.currentPlayerIndex + 1).concat(oldPlayers.slice(0, state.currentPlayerIndex)).find((player) => remainingIds.has(player.id))?.id
      state.players = draftPlayers.map((player, index) => ({ ...player, name: player.name.trim() || defaultPlayerName(index + 1), partnerIds: player.partnerIds.filter((id) => remainingIds.has(id)), detectiveTask: player.detectiveTask && oldPlayers.length !== draftPlayers.length ? { ...player.detectiveTask, turnsRemaining: Math.ceil(player.detectiveTask.turnsRemaining * draftPlayers.length / oldPlayers.length) } : player.detectiveTask }))
      state.currentPlayerIndex = Math.max(0, state.players.findIndex((player) => player.id === nextId))
      if (!remainingIds.has(oldCurrent.id)) {
        const nextPlayer = state.players[state.currentPlayerIndex]!
        state.usedCardsReviewPending = localStorage.getItem('blobba-blobben-used-card-review') !== 'false' && nextPlayer.heldCards.some((id) => id === 'green-reverse' || id.startsWith('thumb-clapper') || id.startsWith('nose-clapper') || id.startsWith('double-clap'))
        state.detectiveReviewPending = Boolean((state.players[state.currentPlayerIndex]?.detectiveTask?.turnsRemaining ?? 1) <= 0)
      }
      applyKlatschenState(state)
      saveBlobbenGame(state)
      applyUsedReview()
      close(); return
    }
  })
  backdrop.addEventListener('input', (event) => {
    const input = event.target as HTMLInputElement
    if (input.dataset.playerEntry !== undefined) {
      const player = draftPlayers.find((item) => item.id === input.dataset.playerEntry)
      if (player) player.name = input.value
    }
  })
  backdrop.addEventListener('focusout', (event) => {
    const input = event.target as HTMLInputElement
    if (input.dataset.playerEntry === undefined || input.value.trim()) return
    const index = draftPlayers.findIndex((player) => player.id === input.dataset.playerEntry)
    if (index < 0) return
    input.value = defaultPlayerName(index + 1)
    draftPlayers[index]!.name = input.value
  })
  backdrop.addEventListener('change', (event) => {
    const input = event.target as HTMLInputElement | HTMLSelectElement
    if (input.matches('[data-menu-used-review]')) {
      draftUsedReview = (input as HTMLInputElement).checked
    }
  })
  backdrop.addEventListener('blobba:online-members-changed', () => {
    if (!onlineSwitching && (view === 'invite' || view === 'offline-switch' || (view === 'players' && isOnline))) draw()
  })
  backdrop.addEventListener('keydown', (event) => { if (event.key === 'Escape') { event.preventDefault(); if (onlineSwitching) return; if (editingAvatarId) { editingAvatarId = null; draw() } else if (view === 'menu') close(); else { view = 'menu'; draw(); backdrop.querySelector<HTMLButtonElement>('button')?.focus() } } else trapBlobbenMenuFocus(event, backdrop) })
  draw()
  app.append(backdrop)
  backdrop.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true })
}

const BLOBBEN_SAVE_KEY = 'blobba.klatschen.save.v1'
const BUSFAHRER_SAVE_KEY = 'blobba.busfahrer.save.v1'
const ACTIVE_ROUND_KEY = 'blobba.active-round.v1'
const FAVORITE_GAMES_STORAGE_KEY = 'blobbaFavoriteGames'
const GAME_RULES_STORAGE_KEY = 'blobba.game-rules.v1'
const CUSTOM_CARD_PRESETS_STORAGE_KEY = 'blobba.customCardPresets'
const DEFAULT_AVATAR_ID = 'bier'
const HOME_GAME_CATEGORIES = ['Kartenspiele', 'Schnell', 'Klassiker', 'Lustig', 'Denkspiele', 'Verteilspiele', 'Teamspiele', 'Wettkampf'] as const
type HomeGameCategory = 'Alle' | typeof HOME_GAME_CATEGORIES[number]

const HOME_GAMES = [
  {
    id: 'blobben',
    categories: ['Kartenspiele', 'Lustig', 'Denkspiele', 'Teamspiele'],
    searchTerms: ['blobben', 'klatschen', 'klatsch', 'kartenkreis', 'regeln', 'aktionskarten'],
  },
  {
    id: 'blobfahrer',
    categories: ['Kartenspiele', 'Klassiker', 'Verteilspiele', 'Wettkampf'],
    searchTerms: ['blobfahrer', 'blobb-fahrer', 'busfahrer', 'bus', 'pyramide', 'karten'],
  },
] as const

let homeSearchQuery = ''
let favoritesOnly = false
let selectedHomeCategory: HomeGameCategory = 'Alle'
let categoryMenuOpen = false
const favoriteGameIds = loadFavoriteGameIds()

const PAGE_TRANSITION_DURATION = 360
const PAGE_TRANSITION_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)'
type PageTransitionDirection = 'forward' | 'back'
const routeScrollPositions = new Map<string, number>()
let isPageTransitionRunning = false
let skipNextHashRender = false

type SetupPlayer = { id: string; profileId: string; name: string; avatarId: string | null; avatar: string; avatarColor: string }
type ProfileEditorContext = { mode: 'primary' | 'new-player' | 'edit-player'; profileId?: string }
type SetupMode = 'offline' | 'online'
type GameKey = 'busfahrer' | 'klatschen'
type OnlineModal = 'create' | 'join' | 'invite' | 'guest-avatar' | 'claim-slot' | null
type SetupUtilityModal = 'info' | 'rules' | null
type BusfahrerDifficulty = 'locker' | 'standard' | 'hart'
type CardPresetId = 'relaxed' | 'classic' | 'party' | 'chaos'
type CardPresetSelection = { type: 'fixed'; id: CardPresetId } | { type: 'custom'; id: string }
type CustomCardPreset = { id: string; name: string; cardCounts: Record<string, number>; createdAt: number; updatedAt: number }
type CardRulesView = 'presets' | 'customize'
type SharedGameState = BusfahrerGameState | KlatschenGameState
type OnlineGroupState = { joined: boolean; isHost: boolean; isHybrid: boolean; inviteCode: string; groupId: string | null; gameKey: GameKey; status: 'lobby' | 'playing' | 'finished'; players: SetupPlayer[]; members: OnlineMember[]; gameState: SharedGameState | null }

let unmountCurrentPage: (() => void) | undefined
const localProfileStorage = {
  getItem: (key: string) => localStorage.getItem(key),
  setItem: (key: string, value: string) => localStorage.setItem(key, value),
}
let profileStore = loadProfileStore()
let players = suggestedPlayers()
let gamePlayerSnapshot: SetupPlayer[] = []
let profileEditorContext: ProfileEditorContext = { mode: 'primary' }
let avatarEditorPlayerId: string | null = null
let editingPlayerId: string | null = null
let setupMode: SetupMode = 'offline'
let activeGame: GameKey = 'busfahrer'
let resumeBlobbenState: KlatschenGameState | null = null
let resumeBusfahrerState: BusfahrerGameState | null = null
let blobbenResumeDismissed = false
let skipBlobbenResumePromptOnce = false
let previousRenderedRoute = ''
let setupUtilityModal: SetupUtilityModal = null
let busfahrerDifficulty: BusfahrerDifficulty = 'standard'
let blobbenCardCounts = Object.fromEntries(klatschenCardGroups.map(({ title, cards }) => [title, defaultKlatschenCardCount(title, cards.length)]))
let customCardPresets = loadCustomCardPresets()
let selectedCardPreset: CardPresetSelection = { type: 'fixed', id: 'classic' }
let cardRulesView: CardRulesView = 'presets'
let cardRulesDraft = { ...blobbenCardCounts }
let cardRulesDraftBaseline = { ...blobbenCardCounts }
let cardPresetNameDialogOpen = false
let cardPresetFormMessage = ''
let cardPresetPendingDeleteId: string | null = null
let editingCardPresetId: string | null = null
let cardPresetNameHasBeenTapped = false
let setupRulesSnapshot: { difficulty: BusfahrerDifficulty; cardCounts: Record<string, number> } | null = null
let activeOnlineModal: OnlineModal = null
let onlineGroup: OnlineGroupState = { joined: false, isHost: false, isHybrid: false, inviteCode: 'BLOBBA-724', groupId: null, gameKey: 'busfahrer', status: 'lobby', players: [], members: [], gameState: null }
let authSession: Session | null = null
let onlineUnsubscribe: (() => void) | undefined
let pendingInviteCode: string | null = null
let onlineNotice = ''
let onlineJoining = false
let onlineSwitching = false
let pendingSlotInvitation: { code: string; details: OnlineInvitation } | null = null
let offlineTransferInProgress = false
let onlineIdentityDraft: { name: string; avatarId: string | null } | null = null
let onlineStarting = false
let onlineRefreshing = false
let onlineWriteQueue = Promise.resolve()
let onlinePendingWrites = 0
let onlineNeedsResync = false
let onlineWriteRevision = 0
let onlineLeaving = false
let authSubmitting = false
let authStateLoaded = false
const ONLINE_AUTH_RETURN_KEY = 'blobba.online.auth-return.v1'
const ONLINE_ROOM_RESUME_KEY = 'blobba.online.room-resume.v1'

function saveOnlineAuthReturn(route: string | null) {
  try {
    if (route) localStorage.setItem(ONLINE_AUTH_RETURN_KEY, route)
    else localStorage.removeItem(ONLINE_AUTH_RETURN_KEY)
  } catch { /* Local storage may be disabled. */ }
}

function takeOnlineAuthReturn() {
  try {
    const route = localStorage.getItem(ONLINE_AUTH_RETURN_KEY)
    saveOnlineAuthReturn(null)
    return route && /^#(?:klatschen|busfahrer)-online(?:\?invite=[A-Za-z0-9-]+)?$/.test(route) ? route : null
  } catch { return null }
}


try {
  const storedRules = JSON.parse(localStorage.getItem(GAME_RULES_STORAGE_KEY) ?? '{}') as {
    busfahrerDifficulty?: BusfahrerDifficulty
    blobbenCardCounts?: Record<string, number>
  }
  if (storedRules.busfahrerDifficulty && ['locker', 'standard', 'hart'].includes(storedRules.busfahrerDifficulty)) {
    busfahrerDifficulty = storedRules.busfahrerDifficulty
  }
  if (storedRules.blobbenCardCounts) {
    if (storedRules.blobbenCardCounts.Spion === undefined && storedRules.blobbenCardCounts.Detektiv !== undefined) {
      storedRules.blobbenCardCounts.Spion = storedRules.blobbenCardCounts.Detektiv
    }
    // Migrate the previous classic defaults (5 categories, 1 rhyming round)
    // to the current classic deck without altering individually configured decks.
    const oldStandard = klatschenCardGroups.every(({ title, cards }) => {
      const legacyDefault = title === 'Kategorie' ? 5
        : title === 'Reimrunde' ? 1
          : ['Daumen-Blobb', 'Doppel-Blobb', 'Nasen-Blobb'].includes(title) ? 4
          : title === 'Wasserfall' ? cards.length
            : defaultKlatschenCardCount(title, cards.length)
      const storedCount = storedRules.blobbenCardCounts?.[title] ?? legacyDefault
      return storedCount === legacyDefault || (title === 'Wasserfall' && storedCount === 0)
    })
    if (oldStandard) {
      storedRules.blobbenCardCounts = Object.fromEntries(klatschenCardGroups.map(({ title, cards }) => [
        title,
        title === 'Wasserfall' ? 0 : defaultKlatschenCardCount(title, cards.length),
      ]))
    }
    blobbenCardCounts = Object.fromEntries(klatschenCardGroups.map(({ title, cards }) => [
      title,
      Math.max(0, Math.min(12, storedRules.blobbenCardCounts?.[title] ?? defaultKlatschenCardCount(title, cards.length))),
    ]))
  }
} catch {
  // Ungültige gespeicherte Regeln fallen auf die Standardwerte zurück.
}

function saveGameRules() {
  localStorage.setItem(GAME_RULES_STORAGE_KEY, JSON.stringify({ busfahrerDifficulty, blobbenCardCounts }))
}

const CARD_PRESETS: Record<CardPresetId, Record<string, number>> = {
  relaxed: Object.fromEntries(klatschenCardGroups.map(({ title, cards }) => [title, Math.max(1, Math.ceil(defaultKlatschenCardCount(title, cards.length) * .65))])),
  classic: Object.fromEntries(klatschenCardGroups.map(({ title, cards }) => [title, defaultKlatschenCardCount(title, cards.length)])),
  party: Object.fromEntries(klatschenCardGroups.map(({ title, cards }) => [title, Math.min(12, Math.max(1, Math.ceil(defaultKlatschenCardCount(title, cards.length) * 1.5)))])),
  chaos: Object.fromEntries([...klatschenCardGroups].sort((a, b) => (a.title === 'Spion' ? 'Detektiv' : a.title).localeCompare(b.title === 'Spion' ? 'Detektiv' : b.title, 'de')).map(({ title }, index) => [title, 1 + ((index * 3) % 5)])),
}

const matchingFixedPreset = (Object.keys(CARD_PRESETS) as CardPresetId[]).find((id) => cardCountsEqual(blobbenCardCounts, CARD_PRESETS[id]))
const matchingCustomPreset = customCardPresets.find((preset) => cardCountsEqual(blobbenCardCounts, preset.cardCounts))
selectedCardPreset = matchingFixedPreset
  ? { type: 'fixed', id: matchingFixedPreset }
  : matchingCustomPreset
    ? { type: 'custom', id: matchingCustomPreset.id }
    : { type: 'fixed', id: 'classic' }

function validatedCardCounts(value: unknown) {
  if (!value || typeof value !== 'object') return null
  const counts = { ...value as Record<string, unknown> }
  if (counts.Spion === undefined && counts.Detektiv !== undefined) counts.Spion = counts.Detektiv
  return Object.fromEntries(klatschenCardGroups.map(({ title, cards }) => [
    title,
    Math.max(0, Math.min(12, typeof counts[title] === 'number' && Number.isFinite(counts[title]) ? Math.round(counts[title]) : defaultKlatschenCardCount(title, cards.length))),
  ]))
}

function loadCustomCardPresets(): CustomCardPreset[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(CUSTOM_CARD_PRESETS_STORAGE_KEY) ?? '[]')
    if (!Array.isArray(parsed)) return []
    return parsed.flatMap((entry): CustomCardPreset[] => {
      const counts = validatedCardCounts(entry?.cardCounts)
      const name = typeof entry?.name === 'string' ? entry.name.trim().slice(0, 24) : ''
      if (!counts || !name || typeof entry?.id !== 'string') return []
      return [{ id: entry.id, name, cardCounts: counts, createdAt: Number(entry.createdAt) || Date.now(), updatedAt: Number(entry.updatedAt) || Date.now() }]
    }).slice(0, 3)
  } catch {
    return []
  }
}

function saveCustomCardPresets() {
  localStorage.setItem(CUSTOM_CARD_PRESETS_STORAGE_KEY, JSON.stringify(customCardPresets))
}

function cardCountsEqual(left: Record<string, number>, right: Record<string, number>) {
  return klatschenCardGroups.every(({ title }) => left[title] === right[title])
}

function selectedCardCounts() {
  if (selectedCardPreset.type === 'fixed') return { ...CARD_PRESETS[selectedCardPreset.id] }
  const custom = customCardPresets.find(({ id }) => id === selectedCardPreset.id)
  return { ...(custom?.cardCounts ?? CARD_PRESETS.classic) }
}

function cardRulesDraftIsDirty() {
  return !cardCountsEqual(cardRulesDraft, cardRulesDraftBaseline)
}

function matchingCustomCardPreset(counts: Record<string, number>, exceptId?: string | null) {
  return customCardPresets.find((preset) => preset.id !== exceptId && cardCountsEqual(counts, preset.cardCounts))
}
let pendingKeyboardPositionCleanup: (() => void) | undefined
let maximumVisualViewportHeight = window.visualViewport?.height ?? window.innerHeight
let keyboardBaselineLayoutWidth = window.innerWidth
let landscapeAddedPlayerId: string | null = null
const ACTIVE_PLAYER_KEYBOARD_GAP = 68
const DEFAULT_IOS_KEYBOARD_DURATION = 250
const ANIMATION_SPEED_MULTIPLIER = 1.15
const KEYBOARD_FRAME_FOLLOW_FACTOR = 1 / ANIMATION_SPEED_MULTIPLIER
const VIEWPORT_ANIMATION_EPSILON = .5
const REQUIRED_STABLE_VIEWPORT_FRAMES = 3
const PLAYER_TAP_MOVE_THRESHOLD = 12
const NON_SCROLLABLE_PLAYER_TAP_THRESHOLD = 16
const PLAYER_TAP_SCROLL_THRESHOLD = 3
const PLAYER_TAP_TIME_THRESHOLD = 500
type PlayerActivationSource = 'add' | 'tap'
type FocusTransitionState = 'idle' | 'waiting-for-native-focus' | 'animating' | 'restoring-normal-layout'
let activePlayerInputId: string | null = null
let pendingSelectAllPlayerId: string | null = null
let pointerPlayerInputId: string | null = null
let focusTransitionId = 0
let focusTransitionState: FocusTransitionState = 'idle'
let pendingFocusPlayerId: string | null = null
let playerPositionFrame = 0
let playerMotionFrame = 0
let keyboardTrackingFrame = 0
let temporaryKeyboardSpacer = 0
let persistentBottomSpacer = 0
let lastPlayerKeyboardTop = 0
let lastKeyboardAnimationDuration = DEFAULT_IOS_KEYBOARD_DURATION * ANIMATION_SPEED_MULTIPLIER
let lastVisualViewportHeight = window.visualViewport?.height ?? window.innerHeight
let lastVisualViewportOffsetTop = window.visualViewport?.offsetTop ?? 0
let playerTapPointerId: number | null = null
let playerTapPlayerId: string | null = null
let playerTapStartX = 0
let playerTapStartY = 0
let playerTapStartedAt = 0
let playerTapMoved = false
let playerTapStartScrollTop = 0
const MIN_PLAYER_PINCH_SCALE = .98
const MAX_PLAYER_PINCH_SCALE = 1.06
const PLAYER_PINCH_SMOOTHING = .28
const PLAYER_PINCH_RETURN_DURATION = 260
let suppressPlayerTapUntil = 0
const activePinchTouchPointers = new Set<number>()
const playerPinchController = {
  active: false,
  startDistance: 0,
  currentScale: 1,
  renderedScale: 1,
  frameId: 0,
  returnAnimationId: 0,
  transitionId: 0,
  renderedTranslateX: 0,
  renderedTranslateY: 0,
  layer: null as HTMLElement | null,
}
const playerNameBeforeEditing = new Map<string, string>()
let appTheme = loadInitialTheme()

function isDarkAppTheme(theme: AppTheme = appTheme) {
  return theme === 'neon' || theme === 'neon-new' || theme === 'green' || theme === 'aurora'
}

function usesNewDarkStyle(theme: AppTheme = appTheme) {
  return theme === 'neon-new' || theme === 'green'
}

function applyAppTheme(theme: AppTheme, remember = true) {
  appTheme = theme
  document.documentElement.dataset.theme = isDarkAppTheme(theme) ? 'neon' : 'light'
  document.documentElement.dataset.themeVariant = usesNewDarkStyle(theme) ? 'neon-new' : theme
  document.documentElement.dataset.themeChoice = theme
  const themeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (themeColor) themeColor.content = theme === 'aurora' ? '#101d2d' : isDarkAppTheme(theme) ? '#120012' : '#f75b04'
  if (remember) saveWebAppTheme(theme)
}

applyAppTheme(appTheme, false)

function updateIPadStandaloneMode() {
  const isStandalone = isStandaloneApp()
  const hasIPadDimensions = window.innerWidth >= 768 && window.innerWidth <= 1366
  const isTouchTablet = navigator.maxTouchPoints > 1
  document.documentElement.classList.toggle('is-standalone', isStandalone)
  document.documentElement.classList.toggle('is-ipad-tablet', hasIPadDimensions && isTouchTablet)
  document.documentElement.classList.toggle('is-ipad-standalone', isStandalone && hasIPadDimensions && isTouchTablet)
}

updateIPadStandaloneMode()
window.addEventListener('resize', updateIPadStandaloneMode)

// Release any lock left by a previously opened version, where supported.
try { window.screen.orientation?.unlock?.() } catch { /* Unsupported on some browsers. */ }

function alignHomeHeaderButtons() {
  if (appTheme === 'aurora') return // Aurora positions the buttons with responsive CSS.
  const logo = app.querySelector<HTMLImageElement>('.home-page .hero-logo')
  const buttons = app.querySelectorAll<HTMLButtonElement>('.home-page .home-profile-button')
  const search = app.querySelector<HTMLElement>('.home-page .game-search')
  if (buttons.length === 2 && search) {
    const searchRect = search.getBoundingClientRect()
    const settingsButton = app.querySelector<HTMLButtonElement>('.home-page .home-settings-button')
    const userButton = app.querySelector<HTMLButtonElement>('.home-page .home-user-button')
    const settingsParent = settingsButton?.offsetParent as HTMLElement | null
    const userParent = userButton?.offsetParent as HTMLElement | null
    if (settingsButton && settingsParent) {
      settingsButton.style.left = `${searchRect.left - settingsParent.getBoundingClientRect().left}px`
      settingsButton.style.right = 'auto'
    }
    if (userButton && userParent) {
      userButton.style.right = `${userParent.getBoundingClientRect().right - searchRect.right}px`
      userButton.style.left = 'auto'
    }
  }
  if (!logo || buttons.length === 0 || logo.getBoundingClientRect().height === 0) return
  if (appTheme === 'green' && buttons.length === 2) {
    const first = buttons[0].getBoundingClientRect()
    const second = buttons[1].getBoundingClientRect()
    buttons.forEach((button) => button.style.removeProperty('top'))
    logo.style.transform = 'none'
    const logoRect = logo.getBoundingClientRect()
    const categories = app.querySelector<HTMLElement>('.categories-filter-button')
    let matchingHeaderCenterY = (first.top + first.height / 2 + second.top + second.height / 2) / 2
    if (search && categories) {
      const searchRect = search.getBoundingClientRect()
      const categoriesRect = categories.getBoundingClientRect()
      const currentGap = searchRect.top - Math.max(first.bottom, second.bottom)
      const desiredGap = categoriesRect.top - searchRect.bottom
      matchingHeaderCenterY += currentGap - desiredGap
    }
    // Keep the whole logo image centered at the same point as before its 6% enlargement.
    const buttonCenterX = (first.left + first.width / 2 + second.left + second.width / 2) / 2
    const previousLogoWidth = logoRect.width / 1.06
    const previousCenterX = buttonCenterX + previousLogoWidth * (0.5 - 1098 / 2172)
    const currentCenterX = logoRect.left + logoRect.width / 2
    buttons.forEach((button) => {
      const parent = button.offsetParent as HTMLElement | null
      const parentTop = parent?.getBoundingClientRect().top ?? 0
      button.style.top = `${matchingHeaderCenterY - parentTop - button.offsetHeight / 2}px`
    })
    const buttonsBottom = Math.max(...Array.from(buttons, (button) => button.getBoundingClientRect().bottom))
    // The existing alignment cancels the CSS offset; apply the requested lift
    // afterward, accounting for the logo's separate scale.
    const logoScale = logo.offsetHeight ? logoRect.height / logo.offsetHeight : 1
    logo.style.transform = `translate(${previousCenterX - currentCenterX}px, ${buttonsBottom - logoRect.bottom - 7 / logoScale}px)`
    return
  }
  const logoRect = logo.getBoundingClientRect()
  const visibleLogoCenterRatio = isDarkAppTheme() ? 0.438 : 0.517
  const centerY = logoRect.top + (logoRect.height * visibleLogoCenterRatio)
  buttons.forEach((button) => {
    button.style.top = `${centerY - (button.offsetHeight / 2)}px`
  })
}

window.addEventListener('resize', () => requestAnimationFrame(alignHomeHeaderButtons))

// The landscape home can be taller than the display; don't leave portrait
// scrolled down to that former position after the device is rotated.
const homeLandscape = window.matchMedia('(orientation: landscape)')
homeLandscape.addEventListener('change', () => {
  if (appTheme !== 'green') return
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const home = app.querySelector<HTMLElement>('.home-page')
    if (!home) return
    if (!homeLandscape.matches) {
      // Recreate the portrait tiles so a browser cannot retain landscape
      // container-query dimensions after rotation.
      renderHome()
      schedulePageScrollModeUpdate()
    } else {
      home.scrollTop = 0
    }
    alignHomeHeaderButtons()
  }))
})

function preventDesktopZoom() {
  const isDesktopPointer = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches
  window.addEventListener('wheel', (event) => {
    if (isDesktopPointer() && event.ctrlKey) event.preventDefault()
  }, { passive: false })
  window.addEventListener('keydown', (event) => {
    if (!isDesktopPointer() || (!event.ctrlKey && !event.metaKey)) return
    if (['+', '-', '=', '0'].includes(event.key)) event.preventDefault()
  })
  window.addEventListener('gesturestart', (event) => {
    if (isDesktopPointer()) event.preventDefault()
  }, { passive: false })
  window.addEventListener('gesturechange', (event) => {
    if (isDesktopPointer()) event.preventDefault()
  }, { passive: false })
}

preventDesktopZoom()

function constrainTouchZoom() {
  if (!window.matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints < 2) return
  const viewportMeta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]')
  if (!viewportMeta) return

  const scalableViewport = 'width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=5, viewport-fit=cover'
  const resetViewport = 'width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, viewport-fit=cover'
  let gestureStartScale = 1
  let isPinching = false
  let resetScheduled = false

  const resetZoomToDefault = () => {
    if (resetScheduled || (window.visualViewport?.scale ?? 1) <= 1) return
    resetScheduled = true
    viewportMeta.content = resetViewport
    requestAnimationFrame(() => requestAnimationFrame(() => {
      viewportMeta.content = scalableViewport
      resetScheduled = false
    }))
  }

  document.addEventListener('gesturestart', (event) => {
    if (resolveAppPinchLayer()) return
    const gesture = event as Event & { scale?: number }
    gestureStartScale = window.visualViewport?.scale ?? gesture.scale ?? 1
    isPinching = true
  }, { passive: true })
  document.addEventListener('gesturechange', (event) => {
    if (resolveAppPinchLayer()) return
    const gesture = event as Event & { scale?: number }
    const relativeScale = gesture.scale ?? 1
    if (gestureStartScale * relativeScale < 1) event.preventDefault()
  }, { passive: false })
  document.addEventListener('gestureend', () => {
    if (resolveAppPinchLayer()) return
    isPinching = false
    resetZoomToDefault()
  }, { passive: true })
  document.addEventListener('touchstart', (event) => {
    if (resolveAppPinchLayer()) return
    if (event.touches.length === 2) isPinching = true
  }, { passive: true })
  document.addEventListener('touchend', (event) => {
    if (resolveAppPinchLayer()) return
    if (!isPinching || event.touches.length !== 0) return
    isPinching = false
    resetZoomToDefault()
  }, { passive: true })
}

constrainTouchZoom()

function touchDistance(touchA: Touch, touchB: Touch) {
  return Math.hypot(touchB.clientX - touchA.clientX, touchB.clientY - touchA.clientY)
}

function resolveAppPinchLayer() {
  return app.querySelector<HTMLElement>('.player-selection-zoom-layer')
    ?? app.querySelector<HTMLElement>('.home-page')
    ?? app.querySelector<HTMLElement>('.busfahrer-page > .busfahrer-shell')
}

function cancelPlayerPinchFrames() {
  if (playerPinchController.frameId) cancelAnimationFrame(playerPinchController.frameId)
  if (playerPinchController.returnAnimationId) cancelAnimationFrame(playerPinchController.returnAnimationId)
  playerPinchController.frameId = 0
  playerPinchController.returnAnimationId = 0
  playerPinchController.transitionId += 1
}

function resetPlayerPinchTransform() {
  cancelPlayerPinchFrames()
  const layer = playerPinchController.layer
  if (layer?.isConnected) {
    layer.style.removeProperty('transform')
    layer.style.removeProperty('transform-origin')
  }
  playerPinchController.active = false
  playerPinchController.startDistance = 0
  playerPinchController.currentScale = 1
  playerPinchController.renderedScale = 1
  playerPinchController.renderedTranslateX = 0
  playerPinchController.renderedTranslateY = 0
  playerPinchController.layer = null
  activePinchTouchPointers.clear()
}

function renderPlayerPinchFrame() {
  const controller = playerPinchController
  if (!controller.layer?.isConnected) {
    resetPlayerPinchTransform()
    return
  }
  const difference = controller.currentScale - controller.renderedScale
  controller.renderedScale += difference * PLAYER_PINCH_SMOOTHING
  controller.layer.style.transform = `translate3d(${controller.renderedTranslateX.toFixed(2)}px, ${controller.renderedTranslateY.toFixed(2)}px, 0) scale(${controller.renderedScale.toFixed(5)})`
  if (controller.active && Math.abs(difference) > .0005) {
    controller.frameId = requestAnimationFrame(renderPlayerPinchFrame)
  } else {
    controller.frameId = 0
  }
}

function animatePlayerPinchBack() {
  const controller = playerPinchController
  if (!controller.layer?.isConnected) {
    resetPlayerPinchTransform()
    return
  }
  cancelPlayerPinchFrames()
  controller.active = false
  controller.currentScale = 1
  const layer = controller.layer
  const startScale = controller.renderedScale
  const startTranslateX = controller.renderedTranslateX
  const startTranslateY = controller.renderedTranslateY
  const startedAt = performance.now()
  const transitionId = controller.transitionId
  const frame = (now: number) => {
    if (transitionId !== controller.transitionId) return
    if (controller.layer !== layer || !layer.isConnected) {
      resetPlayerPinchTransform()
      return
    }
    const progress = Math.min((now - startedAt) / PLAYER_PINCH_RETURN_DURATION, 1)
    const eased = 1 - Math.pow(1 - progress, 3)
    controller.renderedScale = startScale + (1 - startScale) * eased
    controller.renderedTranslateX = startTranslateX * (1 - eased)
    controller.renderedTranslateY = startTranslateY * (1 - eased)
    layer.style.transform = `translate3d(${controller.renderedTranslateX.toFixed(2)}px, ${controller.renderedTranslateY.toFixed(2)}px, 0) scale(${controller.renderedScale.toFixed(5)})`
    if (progress < 1) {
      controller.returnAnimationId = requestAnimationFrame(frame)
      return
    }
    resetPlayerPinchTransform()
  }
  controller.returnAnimationId = requestAnimationFrame(frame)
}

function initializePlayerPinchTransform() {
  resetPlayerPinchTransform()
}

function bindPlayerSelectionPinch() {
  document.addEventListener('gesturestart', (event) => {
    if (resolveAppPinchLayer()) event.preventDefault()
  }, { passive: false })
  document.addEventListener('gesturechange', (event) => {
    if (resolveAppPinchLayer()) event.preventDefault()
  }, { passive: false })
  document.addEventListener('gestureend', (event) => {
    if (!playerPinchController.active) return
    event.preventDefault()
    suppressPlayerTapUntil = performance.now() + 500
    animatePlayerPinchBack()
  }, { passive: false })
  document.addEventListener('touchstart', (event) => {
    if (event.touches.length !== 2) return
    const layer = resolveAppPinchLayer()
    if (!layer || !(event.target as Element).closest('#app')) return
    if (playerPinchController.layer !== layer) resetPlayerPinchTransform()
    cancelPlayerPinchFrames()
    clearPlayerTapTracking()
    const touchA = event.touches[0]
    const touchB = event.touches[1]
    const rect = layer.getBoundingClientRect()
    const continuingVisibleScale = Math.abs(playerPinchController.renderedScale - 1) > .001
    playerPinchController.layer = layer
    playerPinchController.active = true
    playerPinchController.startDistance = touchDistance(touchA, touchB) / playerPinchController.renderedScale
    playerPinchController.currentScale = playerPinchController.renderedScale
    if (!continuingVisibleScale) {
      layer.style.transformOrigin = `${((touchA.clientX + touchB.clientX) / 2) - rect.left}px ${((touchA.clientY + touchB.clientY) / 2) - rect.top}px`
    }
    suppressPlayerTapUntil = performance.now() + 500
    event.preventDefault()
  }, { passive: false, capture: true })
  document.addEventListener('touchmove', (event) => {
    const controller = playerPinchController
    if (!controller.active || event.touches.length !== 2 || !controller.layer?.isConnected) return
    const rawScale = touchDistance(event.touches[0], event.touches[1]) / controller.startDistance
    const resistedScale = rawScale <= 1
      ? 1 - (1 - rawScale) * .35
      : 1 + (rawScale - 1) * .35
    controller.currentScale = Math.max(MIN_PLAYER_PINCH_SCALE, Math.min(resistedScale, MAX_PLAYER_PINCH_SCALE))
    if (!controller.frameId) controller.frameId = requestAnimationFrame(renderPlayerPinchFrame)
    event.preventDefault()
  }, { passive: false, capture: true })
  const finishPinch = (event: TouchEvent) => {
    if (!playerPinchController.active || event.touches.length >= 2) return
    suppressPlayerTapUntil = performance.now() + 500
    animatePlayerPinchBack()
  }
  document.addEventListener('touchend', finishPinch, { passive: true, capture: true })
  document.addEventListener('touchcancel', finishPinch, { passive: true, capture: true })
  document.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'touch') activePinchTouchPointers.add(event.pointerId)
  }, { passive: true, capture: true })
  const finishPointerPinch = (event: PointerEvent) => {
    if (event.pointerType !== 'touch') return
    activePinchTouchPointers.delete(event.pointerId)
    if (!playerPinchController.active || activePinchTouchPointers.size >= 2) return
    suppressPlayerTapUntil = performance.now() + 500
    animatePlayerPinchBack()
  }
  document.addEventListener('pointerup', finishPointerPinch, { passive: true, capture: true })
  document.addEventListener('pointercancel', finishPointerPinch, { passive: true, capture: true })
  document.addEventListener('click', (event) => {
    if (performance.now() >= suppressPlayerTapUntil
      || !(event.target as Element).closest('#app')) return
    event.preventDefault()
    event.stopPropagation()
  }, { capture: true })
  window.addEventListener('orientationchange', initializePlayerPinchTransform)
  window.addEventListener('pageshow', initializePlayerPinchTransform)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !playerPinchController.active) initializePlayerPinchTransform()
  })
}

bindPlayerSelectionPinch()

const PAGE_SCROLL_TOLERANCE = 2
let pageScrollModeFrame = 0
let observedPageScrollContainer: HTMLElement | null = null
let appTouchStartY = 0
let appTouchLastY = 0
const pageScrollResizeObserver = new ResizeObserver(() => schedulePageScrollModeUpdate())

function getPageScrollContainer() {
  if ((appTheme === 'green' || appTheme === 'aurora') && window.matchMedia('(orientation: landscape)').matches) {
    const profilePage = app.querySelector<HTMLElement>('.primary-profile-page')
    if (profilePage) return profilePage
  }
  return app.querySelector<HTMLElement>('.player-selection-page')
    ?? app.querySelector<HTMLElement>('.home-page')
    ?? app.querySelector<HTMLElement>('.setup-page .setup-stage')
    ?? app.querySelector<HTMLElement>('.busfahrer-page > .busfahrer-shell')
}

function updatePageScrollMode() {
  pageScrollModeFrame = 0
  if (playerPinchController.active) return
  const container = getPageScrollContainer()
  const greenLandscapeProfile = (appTheme === 'green' || appTheme === 'aurora') && window.matchMedia('(orientation: landscape)').matches
  if (container?.closest('.primary-profile-page:not(.settings-page)') && !greenLandscapeProfile) {
    container.classList.remove('is-app-scrollable', 'is-app-scroll-locked')
    if (container.scrollTop !== 0) container.scrollTop = 0
    return
  }
  if (container?.classList.contains('home-page')) {
    container.classList.remove('is-app-scroll-locked')
    container.classList.add('is-app-scrollable')
    if (observedPageScrollContainer) pageScrollResizeObserver.disconnect()
    observedPageScrollContainer = null
    return
  }
  if (container?.classList.contains('player-selection-page')) {
    container.classList.remove('is-app-scrollable', 'is-app-scroll-locked')
    if (observedPageScrollContainer) pageScrollResizeObserver.disconnect()
    observedPageScrollContainer = null
    return
  }
  if (container !== observedPageScrollContainer) {
    pageScrollResizeObserver.disconnect()
    observedPageScrollContainer = container
    if (container) {
      pageScrollResizeObserver.observe(container)
      const content = container.firstElementChild
      if (content instanceof HTMLElement) pageScrollResizeObserver.observe(content)
    }
  }
  if (!container) return

  const keyboardMode = container.classList.contains('player-selection-page')
    && (container.classList.contains('is-player-keyboard-open') || getKeyboardHeight() > 40)
  const availableHeight = container.classList.contains('player-selection-page')
    || container.classList.contains('home-page')
    ? app.clientHeight
    : container.clientHeight
  const needsScroll = keyboardMode
    || container.scrollHeight > availableHeight + PAGE_SCROLL_TOLERANCE
  const wasScrollable = container.classList.contains('is-app-scrollable')
  if (needsScroll === wasScrollable
    && container.classList.contains(needsScroll ? 'is-app-scrollable' : 'is-app-scroll-locked')) return

  container.classList.toggle('is-app-scrollable', needsScroll)
  container.classList.toggle('is-app-scroll-locked', !needsScroll)
  if (!needsScroll && container.scrollTop !== 0) container.scrollTop = 0
}

function schedulePageScrollModeUpdate() {
  if (pageScrollModeFrame) return
  pageScrollModeFrame = requestAnimationFrame(updatePageScrollMode)
}

function canActuallyScroll(element: HTMLElement) {
  return element.classList.contains('is-player-keyboard-open')
    || element.scrollHeight > element.clientHeight + PAGE_SCROLL_TOLERANCE
}

function findAllowedTouchScrollContainer(target: EventTarget | null) {
  let element = target instanceof Element ? target : null
  while (element && element !== app) {
    if (element instanceof HTMLElement) {
      const overflowY = getComputedStyle(element).overflowY
      const explicitlyScrollable = element.classList.contains('is-app-scrollable')
        || overflowY === 'auto'
        || overflowY === 'scroll'
      if (explicitlyScrollable && canActuallyScroll(element)) return element
    }
    element = element.parentElement
  }
  return null
}

const KEYBOARD_DISMISS_SWIPE_DISTANCE = 44
const KEYBOARD_DISMISS_VERTICAL_RATIO = 1.35
let keyboardDismissTouchId: number | null = null
let keyboardDismissStartX = 0
let keyboardDismissStartY = 0
let keyboardDismissField: HTMLElement | null = null
let keyboardDismissTriggered = false

function isKeyboardEditingElement(element: Element | null): element is HTMLElement {
  if (element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement) return true
  if (element instanceof HTMLInputElement) {
    return !['button', 'checkbox', 'color', 'file', 'hidden', 'image', 'radio', 'range', 'reset', 'submit']
      .includes(element.type)
  }
  return element instanceof HTMLElement && element.isContentEditable
}

function resetKeyboardDismissSwipe() {
  keyboardDismissTouchId = null
  keyboardDismissField = null
  keyboardDismissTriggered = false
}

function bindGlobalKeyboardDismissSwipe() {
  document.addEventListener('touchstart', (event) => {
    resetKeyboardDismissSwipe()
    if (event.touches.length !== 1 || playerPinchController.active || getKeyboardHeight() <= 40) return
    const activeField = document.activeElement
    if (!isKeyboardEditingElement(activeField)) return
    const touch = event.touches[0]
    const keyboardTop = (window.visualViewport?.offsetTop ?? 0)
      + (window.visualViewport?.height ?? window.innerHeight)
    if (touch.clientY >= keyboardTop) return
    keyboardDismissTouchId = touch.identifier
    keyboardDismissStartX = touch.clientX
    keyboardDismissStartY = touch.clientY
    keyboardDismissField = activeField
  }, { passive: true, capture: true })

  document.addEventListener('touchmove', (event) => {
    if (keyboardDismissTouchId === null || keyboardDismissTriggered
      || event.touches.length !== 1 || playerPinchController.active) return
    const touch = Array.from(event.touches).find((item) => item.identifier === keyboardDismissTouchId)
    if (!touch) {
      resetKeyboardDismissSwipe()
      return
    }
    const deltaX = touch.clientX - keyboardDismissStartX
    const deltaY = touch.clientY - keyboardDismissStartY
    if (deltaY < KEYBOARD_DISMISS_SWIPE_DISTANCE
      || deltaY < Math.abs(deltaX) * KEYBOARD_DISMISS_VERTICAL_RATIO) return
    if (!keyboardDismissField?.isConnected || document.activeElement !== keyboardDismissField) {
      resetKeyboardDismissSwipe()
      return
    }
    keyboardDismissTriggered = true
    keyboardDismissField.blur()
  }, { passive: true, capture: true })

  document.addEventListener('touchend', resetKeyboardDismissSwipe, { passive: true, capture: true })
  document.addEventListener('touchcancel', resetKeyboardDismissSwipe, { passive: true, capture: true })
}

function bindGlobalIOSScrollGuard() {
  document.addEventListener('touchstart', (event) => {
    if (event.touches.length === 1) {
      appTouchStartY = event.touches[0].clientY
      appTouchLastY = appTouchStartY
    }
  }, { passive: true, capture: true })
  document.addEventListener('touchmove', (event) => {
    if (event.touches.length !== 1 || playerPinchController.active) return
    const target = event.target instanceof Element ? event.target : null
    if (target?.closest('.player-selection-page')) return
    if (target?.closest('input[type="range"]')) return
    const scrollContainer = findAllowedTouchScrollContainer(event.target)
    if (!scrollContainer) {
      event.preventDefault()
      return
    }
    const currentY = event.touches[0].clientY
    const deltaY = currentY - appTouchLastY
    appTouchLastY = currentY
    const atTop = scrollContainer.scrollTop <= 0
    const atBottom = scrollContainer.scrollTop + scrollContainer.clientHeight
      >= scrollContainer.scrollHeight - 1
    if (atTop && deltaY > 0 || atBottom && deltaY < 0) event.preventDefault()
  }, { passive: false, capture: true })
  window.addEventListener('scroll', () => {
    if (window.scrollX !== 0 || window.scrollY !== 0) window.scrollTo(0, 0)
    if (document.documentElement.scrollTop !== 0) document.documentElement.scrollTop = 0
    if (document.body.scrollTop !== 0) document.body.scrollTop = 0
  }, { passive: true })
}

const pageScrollMutationObserver = new MutationObserver(() => schedulePageScrollModeUpdate())
pageScrollMutationObserver.observe(app, { childList: true, subtree: true })
window.addEventListener('resize', schedulePageScrollModeUpdate)
window.addEventListener('orientationchange', schedulePageScrollModeUpdate)
window.visualViewport?.addEventListener('resize', schedulePageScrollModeUpdate)
window.visualViewport?.addEventListener('scroll', schedulePageScrollModeUpdate)
bindGlobalKeyboardDismissSwipe()
bindGlobalIOSScrollGuard()
schedulePageScrollModeUpdate()

function createId() {
  return crypto.randomUUID()
}

function loadProfileStore(): ProfileStore {
  return readLocalProfileStore(localProfileStorage, new Set(avatarOptions.map((avatar) => avatar.id)), DEFAULT_AVATAR_ID, createId)
}

function saveProfileStore() {
  return saveLocalProfileStore(localProfileStorage, profileStore)
}

function activeProfile() {
  return profileStore.profiles.find((profile) => profile.id === profileStore.activeProfileId) ?? profileStore.profiles[0]!
}

function setupPlayerFromProfile(profile: StoredProfile): SetupPlayer {
  return {
    id: createId(),
    profileId: profile.id,
    name: profile.name,
    avatarId: profile.avatarId,
    avatar: avatarSource(profile.avatarId),
    avatarColor: avatarColor(profile.avatarId),
  }
}

function randomOfflineAvatar(usedIds: readonly (string | null)[] = []) {
  return chooseRandomAvatar(visibleAvatarOptions(), usedIds.map((id) => visibleAvatarId(id)))?.id ?? DEFAULT_AVATAR_ID
}

function createLocalPlayer(index: number, usedIds: readonly (string | null)[] = players.map((player) => player.avatarId)): SetupPlayer {
  const avatarId = randomOfflineAvatar(usedIds)
  return {
    id: createId(),
    profileId: `local-${createId()}`,
    name: defaultPlayerName(index),
    avatarId,
    avatar: avatarSource(avatarId),
    avatarColor: avatarColor(avatarId),
  }
}

function defaultPlayerName(index: number) {
  return `${appLanguage === 'en' ? 'Player' : 'Spieler'} ${index}`
}

function suggestedPlayers() {
  const profiles = profileStore.lastUsedProfileIds
    .map((id) => profileStore.profiles.find((profile) => profile.id === id))
    .filter((profile): profile is StoredProfile => Boolean(profile))
  const roster: SetupPlayer[] = []
  for (const profile of (profiles.length ? profiles : [activeProfile()])) {
    const player = setupPlayerFromProfile(profile)
    if (!profile.name.trim()) {
      player.avatarId = randomOfflineAvatar(roster.map((member) => member.avatarId))
      player.avatar = avatarSource(player.avatarId)
      player.avatarColor = avatarColor(player.avatarId)
    }
    roster.push(player)
  }
  return roster
}

function syncSetupPlayers(profile: StoredProfile) {
  players = players.map((player) => player.profileId === profile.id
    ? { ...player, name: profile.name, avatarId: profile.avatarId, avatar: avatarSource(profile.avatarId), avatarColor: avatarColor(profile.avatarId) }
    : player)
}

function currentUser() {
  return authSession?.user ?? null
}

function hasPermanentAccount() {
  const user = currentUser()
  return Boolean(user && !user.is_anonymous)
}

function currentOnlineProfile() {
  const profile = activeProfile()
  return onlineIdentityDraft ?? { name: profile.name, avatarId: null }
}

function reservedOnlineAvatarIds() {
  const details = pendingSlotInvitation?.details
  return new Set(details?.status === 'lobby' ? details.taken_avatar_ids ?? [] : [])
}

function onlineAvatarPickerOptions() {
  const primary = visibleAvatarOptions()
  const reserved = reservedOnlineAvatarIds()
  // Keep the familiar collection first. Offer extra distinct images when that
  // collection is fully occupied so large groups don't have to change themes.
  return lobbyAvatarChoices(primary, avatarOptions, reserved)
}

let avatarAvailabilityTimer: number | undefined

function scheduleAvatarAvailabilityRefresh(delay = 2000) {
  window.clearTimeout(avatarAvailabilityTimer)
  const code = pendingSlotInvitation?.details.status === 'lobby' ? pendingSlotInvitation.code : null
  if (activeOnlineModal !== 'guest-avatar' || !code || !app.querySelector('.player-avatar-dialog')) return
  avatarAvailabilityTimer = window.setTimeout(async () => {
    if (activeOnlineModal !== 'guest-avatar' || pendingSlotInvitation?.code !== code || !app.querySelector('.player-avatar-dialog')) return
    try {
      const details = await fetchOnlineInvitation(code)
      if (activeOnlineModal !== 'guest-avatar' || pendingSlotInvitation?.code !== code || !app.querySelector('.player-avatar-dialog')) return
      const changed = JSON.stringify(pendingSlotInvitation.details.taken_avatar_ids ?? []) !== JSON.stringify(details.taken_avatar_ids ?? [])
      pendingSlotInvitation = { code, details }
      const chosen = currentOnlineProfile().avatarId
      if (chosen && reservedOnlineAvatarIds().has(chosen)) {
        onlineIdentityDraft = { ...currentOnlineProfile(), avatarId: null }
        onlineNotice = 'Dieses Profilbild ist inzwischen vergeben. Wähle ein anderes.'
        renderModeMenu()
        return
      }
      if (changed) {
        renderModeMenu()
        return
      }
    } catch (error) { console.warn('[Online] Profilbilder konnten nicht aktualisiert werden.', error) }
    scheduleAvatarAvailabilityRefresh()
  }, delay)
}

function openOnlineAvatarPicker() {
  activeOnlineModal = 'guest-avatar'
  renderModeMenu()
  scheduleAvatarAvailabilityRefresh(0)
}

function rememberOnlineRoom(group: OnlineGroup | null) {
  try {
    if (!group) { sessionStorage.removeItem(ONLINE_ROOM_RESUME_KEY); if (isStandaloneApp() || isTvBrowser()) localStorage.removeItem(ONLINE_ROOM_RESUME_KEY) }
    else {
      const game = group.game_key === 'klatschen' ? 'klatschen' : 'busfahrer'
      const route = `#${game}-online?invite=${encodeURIComponent(group.invite_code)}`
      sessionStorage.setItem(ONLINE_ROOM_RESUME_KEY, route)
      if (isStandaloneApp() || isTvBrowser()) localStorage.setItem(ONLINE_ROOM_RESUME_KEY, route)
    }
  } catch { /* A shared invite can also be reopened directly. */ }
}

function rememberedRoomRoute(): string | null {
  try {
    const route = sessionStorage.getItem(ONLINE_ROOM_RESUME_KEY) ?? ((isStandaloneApp() || isTvBrowser()) ? localStorage.getItem(ONLINE_ROOM_RESUME_KEY) : null)
    return route && /^#(?:klatschen|busfahrer)-online\?invite=[A-Za-z0-9-]+$/.test(route) ? route : null
  } catch { return null }
}

function restoreOnlineRoomRoute() {
  const roomRoute = rememberedRoomRoute()
  const game = window.location.hash.split('?')[0]
  if (roomRoute && (game === '#klatschen' || game === '#busfahrer') && roomRoute.startsWith(`${game}-online?`)) {
    history.replaceState(null, '', roomRoute)
  }
}

function showMissingOnlineMembership(code: string, details: OnlineInvitation, notice: string) {
  clearCurrentOnlineGroup()
  closeBlobbenMenu()
  activeGame = details.game_key === 'klatschen' ? 'klatschen' : 'busfahrer'
  setupMode = 'online'
  pendingInviteCode = code
  pendingSlotInvitation = { code, details }
  activeOnlineModal = details.status === 'playing' && details.is_hybrid ? 'claim-slot' : null
  onlineNotice = notice
  const route = `#${activeGame}-online?invite=${encodeURIComponent(code)}`
  if (window.location.hash === route) renderPage()
  else window.location.hash = route
}

async function restoreRememberedOnlineRoom(): Promise<boolean> {
  const route = rememberedRoomRoute()
  if (!route || route !== window.location.hash || !currentUser() || onlineGroup.groupId) return false
  const code = new URLSearchParams(route.split('?')[1]).get('invite')
  if (!code) return false
  onlineJoining = true
  onlineNotice = 'Spielstand wird wiederhergestellt …'
  renderModeMenu()
  try {
    const details = await fetchOnlineInvitation(code)
    if (window.location.hash !== route) return false
    if (!details.own_slot_id || !details.group_id) {
      showMissingOnlineMembership(code, details, 'Dieses Gerät ist nicht mehr mit der Gruppe verbunden. Du kannst einen freien Spieler auswählen.')
      return true
    }
    const snapshot = await fetchGroupSnapshot(details.group_id)
    if (window.location.hash !== route) return false
    setupMode = 'online'
    pendingInviteCode = null
    pendingSlotInvitation = null
    activeOnlineModal = null
    onlineNotice = ''
    applyOnlineSnapshot(snapshot.group, snapshot.members, false)
    subscribeCurrentGroup()
    if (await handleOfflineTransfer(snapshot.group)) return true
    if (snapshot.group.status === 'finished') {
      clearCurrentOnlineGroup()
      onlineNotice = 'Diese Partie ist beendet.'
    }
    return true
  } catch (error) {
    console.warn('[Online] Wiederherstellung fehlgeschlagen.', error)
    onlineNotice = 'Die Gruppe konnte nicht wiederhergestellt werden. Du kannst es erneut versuchen.'
    return false
  } finally {
    onlineJoining = false
    if (window.location.hash === route) renderModeMenu()
  }
}

function setupPlayerFromMember(member: OnlineMember): SetupPlayer {
  return {
    id: member.slot_id || member.user_id,
    profileId: member.slot_id || member.user_id,
    name: member.name,
    avatarId: member.avatar_id,
    avatar: avatarSource(member.avatar_id),
    avatarColor: avatarColor(member.avatar_id),
  }
}

function rosterFromBlobbenState(state: KlatschenGameState): SetupPlayer[] {
  return rosterFromSavedPlayers(state.players)
}

function rosterFromSavedPlayers(savedPlayers: { id: string; name: string; avatar: string; avatarColor: string }[]): SetupPlayer[] {
  return savedPlayers.map((player) => ({
    id: player.id, profileId: player.id, name: player.name,
    avatarId: avatarOptions.find((option) => option.src === avatarDisplaySource(player.avatar, true))?.id ?? null,
    avatar: player.avatar, avatarColor: player.avatarColor,
  }))
}

function memberSlotId(member: OnlineMember) {
  return member.slot_id || member.user_id
}

function canControlOnlineSlot(playerId: string) {
  const userId = currentUser()?.id
  if (!userId || !onlineGroup.groupId || onlineStarting || onlineSwitching || offlineTransferInProgress) return false
  const owner = onlineGroup.members.find((member) => memberSlotId(member) === playerId)
  return owner ? owner.user_id === userId : onlineGroup.isHybrid && onlineGroup.isHost
}

function applyOnlineSnapshot(group: OnlineGroup, members: OnlineMember[], renderGame = true) {
  const gameKey: GameKey = group.game_key === 'klatschen' ? 'klatschen' : 'busfahrer'
  const previousState = onlineGroup.gameState
  const previousMembers = onlineGroup.members
  const projectedState = (group.game_state as SharedGameState | null) ?? null
  activeGame = gameKey
  onlineGroup = {
    joined: true,
    isHost: group.host_user_id === currentUser()?.id,
    isHybrid: Boolean(group.is_hybrid),
    inviteCode: group.invite_code,
    groupId: group.id,
    gameKey,
    status: group.status,
    players: group.is_hybrid && projectedState && 'players' in projectedState
      ? rosterFromBlobbenState(projectedState) : members.map(setupPlayerFromMember),
    members,
    gameState: projectedState,
  }
  gamePlayerSnapshot = onlineGroup.players
  rememberOnlineRoom(group)
  const currentRoute = window.location.hash.split('?')[0] ?? ''
  if (group.status === 'playing' && onlineGroup.gameState && setupMode === 'online'
      && /^#(?:klatschen|busfahrer)-(?:online|menu)$/.test(currentRoute)) {
    window.location.hash = gameKey
  } else if (renderGame && (group.status === 'playing' || group.status === 'finished') && onlineGroup.gameState
      && window.location.hash.split('?')[0] === `#${gameKey}`
      && (JSON.stringify(previousState) !== JSON.stringify(onlineGroup.gameState) || JSON.stringify(previousMembers) !== JSON.stringify(members))) {
    if (gameKey === 'klatschen' && 'players' in onlineGroup.gameState) applyKlatschenState(onlineGroup.gameState)
    if (gameKey === 'busfahrer' && 'gamePlayers' in onlineGroup.gameState) applyBusfahrerState(onlineGroup.gameState)
  }
  if (JSON.stringify(previousMembers) !== JSON.stringify(members)) {
    app.querySelector('.blobben-settings-backdrop')?.dispatchEvent(new Event('blobba:online-members-changed'))
  }
  reconcileDepartedPlayers()
}

function reconcileDepartedPlayers() {
  // A hybrid seat without a connected device stays in the game and is played
  // on the host's phone; it must never be treated as a departed player.
  if (!onlineGroup.isHost || onlineGroup.isHybrid || !onlineGroup.groupId || !onlineGroup.gameState || onlineGroup.status !== 'playing') return
  const memberIds = new Set(onlineGroup.members.map((member) => member.user_id))
  // The backend preserves every started Blobben slot and lets the host
  // control unclaimed players; only Busfahrer repairs the departing roster.
  if ('players' in onlineGroup.gameState) return
  const previousPlayers = onlineGroup.gameState.gamePlayers
  const nextPlayers = previousPlayers.filter((player) => memberIds.has(player.id))
  if (nextPlayers.length === previousPlayers.length || !nextPlayers.length) return
  const previousActiveId = previousPlayers[onlineGroup.gameState.currentPlayerIndex]?.id
  const nextActiveIndex = previousActiveId && memberIds.has(previousActiveId)
    ? nextPlayers.findIndex((player) => player.id === previousActiveId)
    : Math.min(onlineGroup.gameState.currentPlayerIndex, nextPlayers.length - 1)
  const nextState = {
    ...onlineGroup.gameState,
    gamePlayers: nextPlayers,
    currentPlayerIndex: Math.max(0, nextActiveIndex),
    busDriverIndex: Math.min(onlineGroup.gameState.busDriverIndex, nextPlayers.length - 1),
    hand: nextPlayers[Math.max(0, nextActiveIndex)]?.hand ?? [],
    questionResults: nextPlayers[Math.max(0, nextActiveIndex)]?.questionResults ?? [],
  }
  queueOnlineState(nextState, 'playing')
}

function currentStateActor(state: SharedGameState) {
  const playerList = 'gamePlayers' in state ? state.gamePlayers : state.players
  return playerList[state.currentPlayerIndex]?.id
}

function localPlayerIsCurrent(state: SharedGameState) {
  const actor = currentStateActor(state)
  return Boolean(actor && canControlOnlineSlot(actor))
}

function onlineActionsLocked() {
  return onlinePendingWrites > 0 || onlineNeedsResync || onlineLeaving || onlineStarting || onlineSwitching
}

function lockRenderedOnlineActions() {
  app.querySelectorAll<HTMLButtonElement>('#klatschen-game button, #busfahrer-game button').forEach(button => {
    if (button.dataset.action === 'back' || ['players','close-players','settings'].includes(button.dataset.klatschenAction ?? '')) return
    button.disabled = true
  })
}

function queueOnlineState(nextState: SharedGameState, status: OnlineGroup['status']) {
  const groupId = onlineGroup.groupId
  const user = currentUser()
  if (!groupId || !user || onlineStarting || onlineSwitching || onlineNeedsResync || onlineLeaving) return
  const previous = onlineGroup.gameState
  // Check the actor on the OLD turn before the card moves to another slot.
  // The host may also initiate a real game restart, not arbitrarily advance
  // another device's slot.
  const freshBlobben = 'players' in nextState && nextState.drawIndex === 0 && nextState.phase === 'turn'
    && (!previous || ('players' in previous && previous.drawIndex > 0))
  const hostSetup = onlineGroup.isHost && (freshBlobben || 'gamePlayers' in nextState)
  if (!hostSetup && (!previous || !localPlayerIsCurrent(previous))) return
  if (JSON.stringify(previous) === JSON.stringify(nextState) && onlineGroup.status === status) return
  const snapshot = structuredClone(nextState)
  onlineGroup.gameState = snapshot
  onlineGroup.status = status
  onlinePendingWrites++
  onlineWriteRevision++
  lockRenderedOnlineActions()
  onlineWriteQueue = onlineWriteQueue.then(async () => {
    if (onlineGroup.groupId !== groupId || onlineNeedsResync) return
    await updateOnlineGameState(groupId, snapshot, status)
  }).catch((error) => {
    console.error('[Online] Spielstand konnte nicht synchronisiert werden.', error)
    if (onlineGroup.groupId === groupId) {
      onlineNeedsResync = true
      onlineNotice = 'Verbindung unterbrochen. Der Spielstand wird neu geladen.'
      showHybridNotice(onlineNotice)
    }
  }).finally(() => {
    onlinePendingWrites--
    if (onlinePendingWrites === 0 && onlineGroup.groupId === groupId) {
      onlineNeedsResync = true
      void refreshOnlineGroup()
    }
  })
}

async function refreshOnlineGroup() {
  const groupId = onlineGroup.groupId
  if (!groupId || onlineRefreshing || onlineStarting || onlineSwitching || onlinePendingWrites || onlineLeaving) return
  const revision = onlineWriteRevision
  let stale = false
  onlineRefreshing = true
  try {
    const snapshot = await fetchGroupSnapshot(groupId)
    if (onlineGroup.groupId !== groupId || onlineStarting || onlineSwitching || onlinePendingWrites || onlineLeaving) return
    if (revision !== onlineWriteRevision) { stale = true; return }
    if (await handleOfflineTransfer(snapshot.group)) return
    const changed = onlineGroup.status !== snapshot.group.status
      || JSON.stringify(onlineGroup.members) !== JSON.stringify(snapshot.members)
      || JSON.stringify(onlineGroup.gameState) !== JSON.stringify(snapshot.group.game_state)
    const unlock = onlineNeedsResync
    onlineNeedsResync = false
    if (onlineNotice === 'Verbindung unterbrochen. Der Spielstand wird neu geladen.') onlineNotice = ''
    applyOnlineSnapshot(snapshot.group, snapshot.members, !unlock)
    if (unlock && setupMode === 'online' && window.location.hash === `#${activeGame}` && onlineGroup.gameState) {
      if ('players' in onlineGroup.gameState) applyKlatschenState(onlineGroup.gameState)
      else applyBusfahrerState(onlineGroup.gameState)
    }
    const route = window.location.hash.split('?')[0]
    if (changed && !activeOnlineModal && (route === `#${activeGame}-online` || (setupMode === 'online' && route === `#${activeGame}-menu`))) renderModeMenu()
  } catch (error) {
    if (onlineGroup.groupId !== groupId) return
    console.warn('[Online] Gruppe konnte nicht aktualisiert werden.', error)
    const message = error && typeof error === 'object' && 'message' in error ? String(error.message) : ''
    if (message.includes('Kein Zugriff') && currentUser() && onlineGroup.inviteCode && !onlineLeaving) {
      const code = onlineGroup.inviteCode
      try {
        const details = await fetchOnlineInvitation(code)
        if (onlineGroup.groupId === groupId && details.group_id === groupId && !details.own_slot_id && !onlineLeaving) {
          showMissingOnlineMembership(code, details, 'Dein Handy wurde von der Gruppe getrennt. Der Spieler bleibt im Spiel.')
        }
      } catch (checkError) { console.warn('[Online] Mitgliedschaft konnte nicht geprüft werden.', checkError) }
    }
  } finally {
    onlineRefreshing = false
    if (stale && onlineGroup.groupId === groupId) void refreshOnlineGroup()
  }
}

function subscribeCurrentGroup() {
  onlineUnsubscribe?.()
  onlineUnsubscribe = onlineGroup.groupId ? subscribeToGroup(onlineGroup.groupId, () => { void refreshOnlineGroup() }) : undefined
}

function clearCurrentOnlineGroup() {
  onlineUnsubscribe?.()
  onlineUnsubscribe = undefined
  onlineGroup = { joined: false, isHost: false, isHybrid: false, inviteCode: '', groupId: null, gameKey: activeGame, status: 'lobby', players: [], members: [], gameState: null }
  pendingInviteCode = null
  pendingSlotInvitation = null
  onlineIdentityDraft = null
  onlineNeedsResync = false
  rememberOnlineRoom(null)
}

async function handleOfflineTransfer(group: OnlineGroup) {
  const state = group.game_state as (Partial<KlatschenGameState> & { offlineTransferSlotId?: string; offlineTransferUserId?: string }) | null
  if (group.status !== 'finished' || !state?.offlineTransferSlotId || !state.offlineTransferUserId) return false
  if (offlineTransferInProgress) return true
  const receiverName = state.players?.find((player) => player.id === state.offlineTransferSlotId)?.name ?? 'dem ausgewählten Spieler'
  const mine = state.offlineTransferUserId === currentUser()?.id
  if (mine) {
    offlineTransferInProgress = true
    try {
      const received = await takeOfflineGame(group.id)
      if (!validOfflineBlobbenState(received)) throw new Error('Der vollständige Spielstand wurde noch nicht geladen.')
      // Never discard the server recovery route until the full offline save
      // actually exists on the target device.
      if (!saveBlobbenGame(received, true)) throw new Error('Der Spielstand konnte auf diesem Gerät nicht gespeichert werden.')
      clearCurrentOnlineGroup()
      setupMode = 'offline'
      activeGame = 'klatschen'
      gamePlayerSnapshot = rosterFromBlobbenState(received)
      resumeBlobbenState = received
      closeBlobbenMenu()
      if (window.location.hash === '#klatschen') renderPage()
      else { window.location.hash = '#klatschen'; }
      showHybridNotice('Du spielst jetzt offline weiter. Alle Spieler und Karten bleiben erhalten.')
    } catch (error) {
      console.warn('[Online] Offline-Übernahme fehlgeschlagen.', error)
      showHybridNotice('Der Offline-Spielstand konnte noch nicht geladen werden. Die Übernahme wird automatisch erneut versucht.')
    } finally { offlineTransferInProgress = false }
  } else {
    clearCurrentOnlineGroup()
    setupMode = 'offline'
    onlineNotice = `Das Spiel wird auf dem Handy von ${receiverName} offline fortgesetzt.`
    closeBlobbenMenu()
    if (window.location.hash !== '#klatschen-online') window.location.hash = '#klatschen-online'
    else renderPage()
  }
  return true
}

function closeBlobbenMenu() {
  app.querySelector('.blobben-settings-backdrop')?.remove()
  app.querySelector('.game-leave-backdrop')?.remove()
}

function showHybridNotice(message: string) {
  const toast = document.createElement('div')
  toast.className = 'hybrid-game-notice'
  toast.setAttribute('role', 'status')
  toast.textContent = message
  document.body.append(toast)
  window.setTimeout(() => toast.remove(), 6000)
}

async function leaveCurrentOnlineGroup(): Promise<boolean> {
  const userId = currentUser()?.id
  const groupId = onlineGroup.groupId
  if (!userId || !groupId) return true
  if (onlineLeaving) return false
  onlineLeaving = true
  lockRenderedOnlineActions()
  try {
    await onlineWriteQueue
    await leaveOnlineGroup(groupId, userId)
    if (onlineGroup.groupId === groupId) clearCurrentOnlineGroup()
    return true
  } catch (error) {
    console.warn('[Online] Gruppe konnte nicht verlassen werden.', error)
    onlineNotice = 'Gruppe konnte nicht verlassen werden. Bitte versuche es erneut.'
    showHybridNotice(onlineNotice)
    onlineNeedsResync = true
    return false
  } finally {
    onlineLeaving = false
    if (onlineGroup.groupId === groupId) void refreshOnlineGroup()
  }
}

async function syncRemoteProfile() {
  const user = currentUser()
  if (!user || user.is_anonymous || !onlineAvailable()) return
  const profile = activeProfile()
  await saveRemoteProfile(user, profile.name, profile.avatarId)
}

async function trySyncRemoteProfile() {
  try {
    await syncRemoteProfile()
  } catch (error) {
    console.error('[Auth] profile sync error', error)
  }
}

async function restoreRemoteProfile(createIfMissing = false) {
  const user = currentUser()
  // Guest sessions are transport identities, not personal cloud accounts.
  // Local profile changes must never be replaced by an old guest row.
  if (!user || user.is_anonymous || !onlineAvailable()) return
  const remoteProfile = await loadRemoteProfile(user.id)
  if (currentUser()?.id !== user.id) return
  if (remoteProfile) {
    const profile = activeProfile()
    profile.name = remoteProfile.name ?? profile.name
    profile.avatarId = remoteProfile.avatar_id ?? profile.avatarId
    syncSetupPlayers(profile)
    saveProfileStore()
  } else if (createIfMissing) await syncRemoteProfile()
}

async function loadAuthState() {
  let returnRoute: string | null = null
  try {
    authSession = await getSession()
    if (currentUser()) {
      await restoreRemoteProfile(true)
      returnRoute = takeOnlineAuthReturn()
    }
  } catch (error) {
    console.warn('[Auth] Konto konnte nicht geladen werden.', error)
  } finally { authStateLoaded = true }
  if (await restoreRememberedOnlineRoom()) return
  if (returnRoute && returnRoute !== window.location.hash) window.location.hash = returnRoute
  else renderPage()
}


function playerAvatarMarkup(player: Pick<SetupPlayer, 'avatarId' | 'name' | 'avatarColor'>, className = 'player-avatar') {
  return `<span class="${className} ${player.avatarId ? '' : 'is-default'}" style="--avatar-ring:${safeColor(player.avatarColor)}">${avatarVisualMarkup(player.avatarId, `Profilbild von ${player.name}`, setupMode === 'online' && className !== 'profile-card-avatar')}</span>`
}

function gameTitle() {
  return activeGame === 'klatschen' ? 'BLOBBEN' : 'BLOBB-FAHRER'
}

function gameRoute(suffix = '') {
  return `${activeGame}${suffix}`
}

function activePageScrollTop() {
  return app.querySelector<HTMLElement>('.player-selection-page')?.scrollTop ?? window.scrollY
}

function restorePageScrollTop(value: number) {
  const playerPage = app.querySelector<HTMLElement>('.player-selection-page')
  if (playerPage) playerPage.scrollTop = value
  else window.scrollTo(0, value)
}

async function navigateWithHorizontalSlide(targetHash: string, direction: PageTransitionDirection) {
  if (isPageTransitionRunning) return
  isPageTransitionRunning = true
  const currentHash = window.location.hash.replace(/^#/, '')
  routeScrollPositions.set(currentHash, activePageScrollTop())
  const outgoing = app.cloneNode(true) as HTMLElement
  outgoing.classList.add('page-transition-page', 'is-outgoing')
  outgoing.setAttribute('aria-hidden', 'true')
  outgoing.querySelectorAll('[data-tv-focus]').forEach(element => element.removeAttribute('data-tv-focus'))

  skipNextHashRender = true
  window.location.hash = targetHash
  renderPage()
  restorePageScrollTop(routeScrollPositions.get(targetHash) ?? 0)

  const viewport = document.createElement('div')
  viewport.className = 'page-transition-viewport'
  viewport.append(outgoing)
  document.body.append(viewport)
  document.documentElement.classList.add('is-page-transitioning')
  app.classList.add('page-transition-live-target')

  // Give deferred layout work and image decoding a frame before either page moves.
  await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
  const duration = reducedMotion ? 150 : PAGE_TRANSITION_DURATION
  const outgoingEnd = direction === 'forward' ? '-100%' : '100%'
  const incomingStart = direction === 'forward' ? '100%' : '-100%'
  const outgoingFrames = reducedMotion
    ? [{ opacity: 1 }, { opacity: 0 }]
    : [{ transform: 'translate3d(0, 0, 0)' }, { transform: `translate3d(${outgoingEnd}, 0, 0)` }]
  const incomingFrames = reducedMotion
    ? [{ opacity: 0 }, { opacity: 1 }]
    : [{ transform: `translate3d(${incomingStart}, 0, 0)` }, { transform: 'translate3d(0, 0, 0)' }]
  const options: KeyframeAnimationOptions = { duration, easing: PAGE_TRANSITION_EASING, fill: 'forwards' }
  const animations = [outgoing.animate(outgoingFrames, options), app.animate(incomingFrames, options)]
  await Promise.all(animations.map((animation) => animation.finished.catch(() => undefined)))

  app.classList.remove('page-transition-live-target')
  viewport.remove()
  document.documentElement.classList.remove('is-page-transitioning')
  isPageTransitionRunning = false
  document.dispatchEvent(new CustomEvent('blobba:page-transition-complete', { detail: { targetHash, direction } }))
}

function bindHomeGameSlide(button: HTMLButtonElement, game: GameKey, route: string) {
  let pointerStart: { id: number; x: number; y: number } | null = null
  let moved = false
  let opening = false
  button.addEventListener('pointerdown', (event) => {
    pointerStart = { id: event.pointerId, x: event.clientX, y: event.clientY }
    moved = false
  })
  button.addEventListener('pointermove', (event) => {
    if (pointerStart?.id === event.pointerId && Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y) > 10) moved = true
  })
  button.addEventListener('pointercancel', () => { moved = true; pointerStart = null })
  button.addEventListener('click', async (event) => {
    if (moved || opening || isPageTransitionRunning) return
    event.preventDefault()
    opening = true
    game === 'busfahrer' ? playActionSound('select') : playSound('ui-click')
    if (appTheme === 'green' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      button.classList.add('is-tap-feedback')
      await new Promise<void>((resolve) => window.setTimeout(resolve, 140))
      button.classList.remove('is-tap-feedback')
      await new Promise<void>((resolve) => window.setTimeout(resolve, 140))
    }
    if (!button.isConnected || isPageTransitionRunning) { opening = false; return }
    activeGame = game
    setupMode = 'offline'
    activeOnlineModal = null
    void navigateWithHorizontalSlide(route, 'forward')
  })
}

function saveBlobbenGame(state: KlatschenGameState, forceTransfer = false) {
  try {
    // A fresh table before the first draw is only a setup state, not a game to resume.
    let prior: { state?: KlatschenGameState; freshTransfer?: boolean } | null = null
    if (!forceTransfer && state.drawIndex <= 0) {
      try { prior = JSON.parse(localStorage.getItem(BLOBBEN_SAVE_KEY) ?? 'null') } catch { /* Replace invalid old save. */ }
    }
    const freshTransfer = state.drawIndex <= 0 && (forceTransfer || Boolean(prior?.freshTransfer && JSON.stringify(prior.state?.deck) === JSON.stringify(state.deck)))
    if (state.phase === 'finished' || (state.drawIndex <= 0 && !freshTransfer)) {
      localStorage.removeItem(BLOBBEN_SAVE_KEY)
      return true
    }
    const avatarIds = state.players.map((player) => avatarOptions.find((avatar) => avatar.src === avatarDisplaySource(player.avatar, true))?.id ?? null)
    localStorage.setItem(BLOBBEN_SAVE_KEY, JSON.stringify({ state, avatarIds, freshTransfer }))
    return true
  } catch {
    // Storage can be unavailable or full; the current game remains playable.
    return false
  }
}

function loadBlobbenGame(): KlatschenGameState | null {
  try {
    const saved = decodeBlobbenSave(localStorage.getItem(BLOBBEN_SAVE_KEY))
    if (!saved) return null
    saved.state.players.forEach((player, index) => {
      const avatarId = saved.avatarIds[index]
      if (avatarId && avatarSource(avatarId)) player.avatar = avatarSource(avatarId)
    })
    return saved.state
  } catch {
    return null
  }
}

function saveBusfahrerGame(state: BusfahrerGameState) {
  try {
    if (!validGameSnapshot(state, 'busfahrer')) return false
    const avatarIds = state.gamePlayers.map(player => avatarOptions.find(avatar => avatar.src === avatarDisplaySource(player.avatar, true))?.id ?? null)
    localStorage.setItem(BUSFAHRER_SAVE_KEY, JSON.stringify({state, avatarIds}))
    return true
  } catch { return false }
}

function loadBusfahrerGame(): BusfahrerGameState | null {
  try {
    const saved = JSON.parse(localStorage.getItem(BUSFAHRER_SAVE_KEY) ?? 'null') as {state?: BusfahrerGameState; avatarIds?: (string | null)[]} | null
    if (!saved?.state || !validGameSnapshot(saved.state, 'busfahrer')) return null
    saved.state.gamePlayers.forEach((player,index) => {
      const avatarId = saved.avatarIds?.[index]
      if (avatarId && avatarSource(avatarId)) player.avatar = avatarSource(avatarId)
    })
    return saved.state
  } catch { return null }
}

function rememberActiveRound(route: string) {
  if (!isStandaloneApp() && !isTvBrowser()) return
  try {
    if (route === '#klatschen' || route === '#busfahrer') localStorage.setItem(ACTIVE_ROUND_KEY, route)
    else if (!/^#(?:klatschen|busfahrer)-online\?invite=/.test(window.location.hash)) localStorage.removeItem(ACTIVE_ROUND_KEY)
  } catch { /* The game remains playable without storage. */ }
}

function preserveRoundForUpdate() {
  if (isPageTransitionRunning || onlineJoining || onlineStarting || onlineSwitching || onlineLeaving) return false
  if (onlineGroup.groupId) return !onlineActionsLocked()
  const route = location.hash.split('?')[0]
  if (route === '#klatschen' && app.querySelector('#klatschen-game')) {
    const state = getKlatschenState()
    return validOfflineBlobbenState(state) && saveBlobbenGame(state, true)
  }
  if (route === '#busfahrer' && app.querySelector('#busfahrer-game')) return saveBusfahrerGame(getBusfahrerState())
  return true
}

function restartBlobbenInPlace() {
  if (setupMode === 'online' && onlineGroup.groupId && onlineActionsLocked()) {
    showHybridNotice('Der Spielstand wird synchronisiert. Bitte warte kurz.')
    return
  }
  localStorage.removeItem(BLOBBEN_SAVE_KEY)
  resumeBlobbenState = null
  blobbenResumeDismissed = true
  skipBlobbenResumePromptOnce = false
  restartKlatschenGame()
}

function hasLastOfflineGame() {
  if (activeGame === 'klatschen') return Boolean(loadBlobbenGame())
  const saved = loadBusfahrerGame()
  return Boolean(saved && saved.phase !== 'final')
}

function resumeLastOfflineGame() {
  if (setupMode !== 'offline' || isPageTransitionRunning) return
  if (activeGame === 'klatschen') {
    const saved = loadBlobbenGame()
    if (!saved) { renderModeMenu(); return }
    resumeBlobbenState = saved
    players = rosterFromBlobbenState(saved)
    blobbenResumeDismissed = true
  } else {
    const saved = loadBusfahrerGame()
    if (!saved || saved.phase === 'final') { renderModeMenu(); return }
    resumeBusfahrerState = saved
    players = rosterFromSavedPlayers(saved.gamePlayers)
  }
  gamePlayerSnapshot = players.map(player => ({ ...player }))
  playSound('ui-confirm')
  void navigateWithHorizontalSlide(activeGame, 'forward')
}

function showBlobbenResumeConfirmation() {
  if (blobbenResumeDismissed || activeGame !== 'klatschen' || setupMode !== 'offline' || !loadBlobbenGame()) return
  const backdrop = document.createElement('div')
  backdrop.className = 'game-leave-backdrop blobben-resume-backdrop'
  backdrop.innerHTML = `<section class="game-leave-dialog" role="dialog" aria-modal="true" aria-labelledby="blobben-resume-title" aria-describedby="blobben-resume-description">
    <h2 id="blobben-resume-title">Spiel fortsetzen?</h2>
    <p id="blobben-resume-description">Möchtest du dein letztes Blobben-Spiel weiterspielen?</p>
    <div class="game-leave-actions"><button type="button" class="game-button" data-resume-no>Nein</button><button type="button" class="game-button primary" data-resume-yes>Ja</button></div>
  </section>`
  app.append(backdrop)
  const no = backdrop.querySelector<HTMLButtonElement>('[data-resume-no]')!
  const yes = backdrop.querySelector<HTMLButtonElement>('[data-resume-yes]')!
  const dismiss = () => { blobbenResumeDismissed = true; backdrop.remove() }
  no.addEventListener('click', () => { playSound('ui-back'); dismiss() })
  yes.addEventListener('click', () => {
    dismiss()
    resumeLastOfflineGame()
  })
  backdrop.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') { event.preventDefault(); dismiss() }
    if (event.key === 'Tab') { event.preventDefault(); (document.activeElement === no ? yes : no).focus() }
  })
  no.focus({ preventScroll: true })
}

function renderPage() {
  resetPlayerPinchTransform()
  document.documentElement.classList.remove('home-active')
  document.body.classList.remove('page-player-selection')
  pendingKeyboardPositionCleanup?.()
  pendingKeyboardPositionCleanup = undefined
  unmountCurrentPage?.()
  unmountCurrentPage = undefined

  const route = window.location.hash
  const [routeBase, routeQuery = ''] = route.split('?')
  const enteringBlobbenSelection = (routeBase === '#klatschen-menu' || routeBase === '#klatschen-offline') && previousRenderedRoute !== routeBase
  if (enteringBlobbenSelection) {
    if (skipBlobbenResumePromptOnce) {
      blobbenResumeDismissed = true
      skipBlobbenResumePromptOnce = false
    }
    else blobbenResumeDismissed = false
  }
  const rerenderingBlobbenGame = routeBase === '#klatschen' && previousRenderedRoute === routeBase
  const rerenderingBusfahrerGame = routeBase === '#busfahrer' && previousRenderedRoute === routeBase
  rememberActiveRound(routeBase ?? '')
  previousRenderedRoute = routeBase ?? ''
  const inviteFromRoute = new URLSearchParams(routeQuery).get('invite')
  if (inviteFromRoute) pendingInviteCode = inviteFromRoute.trim().toUpperCase()
  const usesDarkTheme = routeBase.startsWith('#busfahrer') || routeBase.startsWith('#klatschen') || routeBase === '#profile'
  document.documentElement.classList.toggle('busfahrer-active', usesDarkTheme)
  document.body.classList.toggle('busfahrer-active', usesDarkTheme)

  if (routeBase === '#busfahrer') {
    activeGame = 'busfahrer'
    const isOnlineGame = setupMode === 'online' && Boolean(onlineGroup.groupId)
    const savedState = !isOnlineGame ? resumeBusfahrerState ?? (rerenderingBusfahrerGame ? loadBusfahrerGame() : null) : null
    const snapshot = savedState ? rosterFromSavedPlayers(savedState.gamePlayers) : gamePlayerSnapshot.length ? gamePlayerSnapshot : players
    resumeBusfahrerState = null
    app.innerHTML = '<main class="busfahrer-page" id="busfahrer-game"></main>'
    unmountCurrentPage = mountBusfahrer(app.querySelector<HTMLElement>('#busfahrer-game')!, snapshot.map(({ profileId, name, avatar, avatarColor }) => ({ id: profileId, name, avatar, avatarColor })), {
      difficulty: busfahrerDifficulty,
      ...(!isOnlineGame ? { initialState: savedState, onStateChange: saveBusfahrerGame } : {}),
      ...(isOnlineGame ? {
      localPlayerId: authSession?.user.id,
      actionsLocked: onlineActionsLocked,
      initialState: onlineGroup.gameState && 'gamePlayers' in onlineGroup.gameState ? onlineGroup.gameState : null,
      onStateChange: (state) => { queueOnlineState(state, state.phase === 'final' ? 'finished' : 'playing') },
      onLeave: () => { void leaveCurrentOnlineGroup() },
      } : {}),
    })
    return
  }
  if (routeBase === '#klatschen') {
    activeGame = 'klatschen'
    const isOnlineGame = setupMode === 'online' && Boolean(onlineGroup.groupId)
    const savedState = !isOnlineGame ? resumeBlobbenState ?? (rerenderingBlobbenGame ? loadBlobbenGame() : null) : null
    const snapshot = savedState ? rosterFromBlobbenState(savedState) : gamePlayerSnapshot.length ? gamePlayerSnapshot : players
    app.innerHTML = '<main class="busfahrer-page" id="klatschen-game"></main>'
    const gameCardCounts = {
      ...blobbenCardCounts,
      'Blobb-Partner': Math.max(0, snapshot.length - 2),
    }
    resumeBlobbenState = null
    unmountCurrentPage = mountKlatschen(app.querySelector<HTMLElement>('#klatschen-game')!, snapshot.map(({ profileId, name, avatar, avatarColor }) => ({ id: profileId, name, avatar, avatarColor })), {
      cardCounts: gameCardCounts,
      onSettings: showBlobbenSettingsMenu,
      deferInitialDealUntilTransition: isPageTransitionRunning,
      ...(!isOnlineGame ? { initialState: savedState, onStateChange: (state) => { saveBlobbenGame(state, true) } } : {}),
      ...(!isOnlineGame ? { onRestart: () => { localStorage.removeItem(BLOBBEN_SAVE_KEY); blobbenResumeDismissed = true; resumeBlobbenState = null } } : {}),
      ...(setupMode === 'online' && onlineGroup.groupId ? {
      canControlPlayer: canControlOnlineSlot,
      actionsLocked: onlineActionsLocked,
      initialState: onlineGroup.gameState && 'players' in onlineGroup.gameState ? onlineGroup.gameState : null,
      onStateChange: (state) => { queueOnlineState(state, state.phase === 'finished' ? 'finished' : 'playing') },
      onLeave: () => { void leaveCurrentOnlineGroup() },
      } : {}),
    })
    if (!isOnlineGame) saveBlobbenGame(getKlatschenState(), true)
    return
  }
  if (routeBase === '#busfahrer-menu' || routeBase === '#klatschen-menu') {
    activeGame = routeBase.startsWith('#klatschen') ? 'klatschen' : 'busfahrer'
    return renderModeMenu()
  }
  if (routeBase === '#busfahrer-offline' || routeBase === '#klatschen-offline') {
    activeGame = routeBase.startsWith('#klatschen') ? 'klatschen' : 'busfahrer'
    setupMode = 'offline'
    return renderOfflineMenu()
  }
  if (routeBase === '#busfahrer-online' || routeBase === '#klatschen-online') {
    activeGame = routeBase.startsWith('#klatschen') ? 'klatschen' : 'busfahrer'
    setupMode = 'online'
    return renderOnlineMenu()
  }
  if (routeBase === '#busfahrer-profile-picker' || routeBase === '#klatschen-profile-picker') {
    activeGame = routeBase.startsWith('#klatschen') ? 'klatschen' : 'busfahrer'
    return renderProfilePicker()
  }
  if (routeBase === '#busfahrer-profile-editor' || routeBase === '#klatschen-profile-editor') {
    activeGame = routeBase.startsWith('#klatschen') ? 'klatschen' : 'busfahrer'
    return renderProfileEditor()
  }
  if (routeBase === '#profile') {
    profileEditorContext = { mode: 'primary', profileId: profileStore.activeProfileId }
    return renderProfileEditor()
  }
  if (routeBase === '#settings') return renderSettingsPlaceholder()
  renderHome()
}

function renderHome() {
  document.documentElement.classList.add('home-active')
  app.innerHTML = `<main class="home-page">
    <button class="home-profile-button home-settings-button" type="button" aria-label="Einstellungen öffnen" title="Einstellungen öffnen">
      ${usesNewDarkStyle() ? `<svg class="home-header-icon home-header-icon-symmetric" aria-hidden="true" viewBox="0 0 24 24"><defs><mask id="home-gear-center"><rect width="24" height="24" fill="white"></rect><circle cx="12" cy="12" r="3.2" fill="black"></circle></mask></defs><g mask="url(#home-gear-center)"><circle cx="12" cy="12" r="7.4"></circle><rect x="10.2" y="1" width="3.6" height="22" rx="1.1"></rect><rect x="10.2" y="1" width="3.6" height="22" rx="1.1" transform="rotate(45 12 12)"></rect><rect x="10.2" y="1" width="3.6" height="22" rx="1.1" transform="rotate(90 12 12)"></rect><rect x="10.2" y="1" width="3.6" height="22" rx="1.1" transform="rotate(135 12 12)"></rect></g></svg>` : ''}
      ${usesNewDarkStyle() ? `<svg class="home-header-icon" aria-hidden="true" viewBox="0 0 24 24"><path fill-rule="evenodd" d="M10 2h4l.6 2.5c.6.2 1.1.4 1.6.7l2.2-1.3 2.8 2.8-1.3 2.2c.3.5.5 1 .7 1.6l2.4.5v4l-2.4.6c-.2.6-.4 1.1-.7 1.6l1.3 2.2-2.8 2.8-2.2-1.3c-.5.3-1 .5-1.6.7L14 24h-4l-.6-2.4c-.6-.2-1.1-.4-1.6-.7l-2.2 1.3-2.8-2.8 1.3-2.2c-.3-.5-.5-1-.7-1.6L1 15v-4l2.4-.5c.2-.6.4-1.1.7-1.6L2.8 6.7l2.8-2.8 2.2 1.3c.5-.3 1-.5 1.6-.7L10 2Zm2 6.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z"></path></svg>` : `<svg class="home-header-icon" aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-2.83 2.83-.06-.06a1.7 1.7 0 0 0-1.88-.34 1.7 1.7 0 0 0-1.03 1.56V21h-4v-.09A1.7 1.7 0 0 0 9 19.36a1.7 1.7 0 0 0-1.88.34l-.06.06-2.83-2.83.06-.06A1.7 1.7 0 0 0 4.63 15a1.7 1.7 0 0 0-1.55-1H3v-4h.09A1.7 1.7 0 0 0 4.64 9a1.7 1.7 0 0 0-.34-1.88l-.06-.06 2.83-2.83.06.06A1.7 1.7 0 0 0 9 4.63a1.7 1.7 0 0 0 1-1.55V3h4v.09A1.7 1.7 0 0 0 15 4.64a1.7 1.7 0 0 0 1.88-.34l.06-.06 2.83 2.83-.06.06A1.7 1.7 0 0 0 19.37 9a1.7 1.7 0 0 0 1.55 1H21v4h-.09A1.7 1.7 0 0 0 19.4 15Z"></path></svg>`}
    </button>
    <button class="home-profile-button home-user-button" type="button" aria-label="Profil öffnen" title="Profil öffnen">
      ${usesNewDarkStyle() ? `<svg class="home-header-icon home-header-icon-symmetric" aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="7.5" r="4.5"></circle><path d="M4 20C4 16 7.6 13.5 12 13.5S20 16 20 20Q20 21.5 18.5 21.5H5.5Q4 21.5 4 20Z"></path></svg>` : ''}
      ${usesNewDarkStyle() ? `<svg class="home-header-icon" aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="7.5" r="4.5"></circle><path d="M4 20c0-3.9 3.6-6.5 8-6.5s8 2.6 8 6.5c0 .8-.6 1.5-1.5 1.5h-13C4.6 21.5 4 20.8 4 20Z"></path></svg>` : `<svg class="home-header-icon" aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"></circle><path d="M4.5 21a7.5 7.5 0 0 1 15 0c-2.2 1.25-12.8 1.25-15 0Z"></path></svg>`}
    </button>
    <header class="hero-header">
      ${appTheme === 'aurora'
        ? `<div class="aurora-brand"><img class="aurora-mascot" src="${auroraOcti}" alt=""><div class="aurora-brand-type"><span class="aurora-brand-name">BLOBBA</span><span class="aurora-edition">GOOD VIBES</span></div></div>`
        : usesNewDarkStyle()
        ? `<picture class="hero-logo-picture hero-logo-picture-new">
            ${appTheme === 'green' ? homePortraitSource(heroLogoGreenPortrait) : ''}
            <img class="hero-logo" src="${appTheme === 'green' ? heroLogoGreenTest : heroLogoNeonNew}" alt="BLOBBA">
          </picture>`
        : appTheme === 'neon'
        ? `<picture class="hero-logo-picture">
            <source media="(max-width: 1024px)" srcset="${heroLogoNeonMobile}">
            <img class="hero-logo" src="${heroLogoNeon}" alt="BLOBBA">
          </picture>`
        : `<img class="hero-logo" src="${heroLogo}" alt="BLOBBA">`}
    </header>
    <div class="home-games-area">
      <section class="game-filters" aria-label="Spiele filtern">
      <label class="game-search games-search-bar">
        <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"></circle><path d="m16.5 16.5 4 4"></path></svg>
        <input type="search" placeholder="Spiele suchen" value="${escapeHtml(homeSearchQuery)}" aria-label="Spiele suchen">
      </label>
      <div class="game-toolbar">
        <button class="categories-filter-button${selectedHomeCategory !== 'Alle' ? ' is-active' : ''}" type="button" aria-expanded="${categoryMenuOpen}" aria-controls="home-category-menu">
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 6h16M7 12h10M10 18h4"></path></svg>
          <span class="category-filter-label">${escapeHtml(selectedHomeCategory === 'Alle' ? 'Kategorien' : selectedHomeCategory)}</span>
        </button>
        <button class="favorites-filter-button" type="button" aria-pressed="${favoritesOnly}">
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 20.4 3.7 12.7a5.2 5.2 0 0 1 7.4-7.3l.9.9.9-.9a5.2 5.2 0 0 1 7.4 7.3Z"></path></svg>
          <span>Favoriten</span>
        </button>
      </div>
      <div class="category-menu" id="home-category-menu"${categoryMenuOpen ? '' : ' hidden'}>
        ${(['Alle', ...HOME_GAME_CATEGORIES] as HomeGameCategory[]).map((category) => `<button class="category-chip${selectedHomeCategory === category ? ' is-selected' : ''}" type="button" data-home-category="${category}" aria-pressed="${selectedHomeCategory === category}">${category}</button>`).join('')}
      </div>
      </section>
      <h2 class="home-section-title">Spiele</h2>
      <section class="game-list" aria-label="Spiele">
      <div class="game-tile-wrap" data-home-game="blobben">
        <button class="busfahrer-button klatschen-home-button" type="button" aria-label="Blobben öffnen">
          <span class="premium-game-frame" aria-hidden="true">
            <i class="premium-game-card-surface"></i>
            <i class="premium-game-frame-channel"></i>
            <i class="premium-game-frame-details"></i>
          </span>
          ${appTheme === 'aurora' ? homeTileImage(auroraBlobben, auroraBlobbenSmall)
            : appTheme === 'green'
            ? homeTileImage(blobbenHomeImageGreen, blobbenHomeImagePortrait)
            : homeTileImage(usesNewDarkStyle() ? blobbenGameImageNeonNew : appTheme === 'neon' ? blobbenGameImageNeon : blobbenGameImage)}
          <span class="busfahrer-button-label">BLOBBEN</span>${appTheme === 'aurora' ? '<span class="aurora-game-tag">Kartenkreis · Aktionen</span><span class="aurora-play-mark" aria-hidden="true">▶</span>' : ''}
        </button>
        ${favoriteHeartMarkup('blobben')}
      </div>
      <div class="game-tile-wrap" data-home-game="blobfahrer">
        <button class="busfahrer-button blobfahrer-home-button" type="button" aria-label="Busfahrer öffnen">
          <span class="premium-game-frame" aria-hidden="true">
            <i class="premium-game-card-surface"></i>
            <i class="premium-game-frame-channel"></i>
            <i class="premium-game-frame-details"></i>
          </span>
          ${appTheme === 'aurora' ? homeTileImage(auroraBus, auroraBusSmall)
            : appTheme === 'green'
            ? homeTileImage(busfahrerHomeImageGreen, busfahrerHomeImagePortrait)
            : homeTileImage(usesNewDarkStyle() ? busfahrerGameImageNeonNew : appTheme === 'neon' ? busfahrerGameImageNeon : busfahrerGameImage)}
          <span class="busfahrer-button-label">BLOBB-FAHRER</span>${appTheme === 'aurora' ? '<span class="aurora-game-tag">Karten · Pyramide · Bus</span><span class="aurora-play-mark" aria-hidden="true">▶</span>' : ''}
        </button>
        ${favoriteHeartMarkup('blobfahrer')}
      </div>
        <p class="game-filter-empty" role="status" hidden></p>
      </section>
    </div>
  </main>`
  const homeLogo = app.querySelector<HTMLImageElement>('.hero-logo, .aurora-mascot')!
  homeLogo.addEventListener('load', alignHomeHeaderButtons, { once: true })
  requestAnimationFrame(alignHomeHeaderButtons)
  app.querySelector<HTMLButtonElement>('.home-user-button')!.addEventListener('click', () => { playSound('ui-click'); void navigateWithHorizontalSlide('profile', 'forward') })
  app.querySelector<HTMLButtonElement>('.home-settings-button')!.addEventListener('click', () => { playSound('ui-click'); void navigateWithHorizontalSlide('settings', 'forward') })
  bindHomeGameSlide(app.querySelector<HTMLButtonElement>('.blobfahrer-home-button')!, 'busfahrer', 'busfahrer-menu')
  bindHomeGameSlide(app.querySelector<HTMLButtonElement>('.klatschen-home-button')!, 'klatschen', 'klatschen-menu')
  app.querySelector<HTMLInputElement>('.game-search input')!.addEventListener('input', (event) => {
    homeSearchQuery = (event.currentTarget as HTMLInputElement).value
    updateHomeFilters()
  })
  app.querySelector<HTMLButtonElement>('.categories-filter-button')!.addEventListener('click', () => {
    playSound('ui-click')
    categoryMenuOpen = !categoryMenuOpen
    updateCategoryMenu()
  })
  app.querySelectorAll<HTMLButtonElement>('.category-chip').forEach((button) => {
    button.addEventListener('click', () => {
      playSound('ui-click')
      selectedHomeCategory = button.dataset.homeCategory as HomeGameCategory
      updateCategoryMenu()
      updateHomeFilters()
    })
  })
  app.querySelector<HTMLButtonElement>('.favorites-filter-button')!.addEventListener('click', () => {
    playSound('ui-click')
    favoritesOnly = !favoritesOnly
    updateHomeFilters()
  })
  app.querySelectorAll<HTMLButtonElement>('.favorite-heart-button').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.preventDefault()
      event.stopPropagation()
      const gameId = button.dataset.favoriteGame!
      const wasFavorite = favoriteGameIds.has(gameId)
      wasFavorite ? favoriteGameIds.delete(gameId) : favoriteGameIds.add(gameId)
      playSound(wasFavorite ? 'favorite-off' : 'favorite-on')
      try {
        localStorage.setItem(FAVORITE_GAMES_STORAGE_KEY, JSON.stringify([...favoriteGameIds]))
      } catch {
        // Favoriten funktionieren weiterhin für die aktuelle Sitzung.
      }
      updateHomeFilters()
    })
  })
  updateCategoryMenu()
  updateHomeFilters()
}

function renderSettingsPlaceholder() {
  const sound = getSoundSettings()
  setupShell(`<div class="primary-profile-frame"><div class="setup-panel sound-settings-panel shared-main-panel">
    <label class="settings-control-row settings-language"><strong>Sprache</strong><select name="app-language" aria-label="Sprache"><option value="de" ${appLanguage === 'de' ? 'selected' : ''}>Deutsch</option><option value="en" ${appLanguage === 'en' ? 'selected' : ''}>Englisch</option></select></label>
    <fieldset class="theme-settings-group">
      <legend>Design</legend>
      <label class="theme-settings-option"><input type="radio" name="app-theme" value="neon" ${appTheme === 'neon' ? 'checked' : ''}><span>Dunkelmodus</span></label>
      <label class="theme-settings-option"><input type="radio" name="app-theme" value="green" ${appTheme === 'green' ? 'checked' : ''}><span>Grüner Modus</span></label>
      <label class="theme-settings-option aurora-theme-option"><input type="radio" name="app-theme" value="aurora" ${appTheme === 'aurora' ? 'checked' : ''}><span>Aurora</span></label>
    </fieldset>
    <div class="settings-divider" aria-hidden="true"></div>
    <section class="settings-audio-section" aria-labelledby="settings-audio-title">
      <h2 id="settings-audio-title">Audio</h2>
      <div class="settings-control-row"><strong>Soundeffekte</strong><label class="sound-toggle"><input type="checkbox" aria-label="Soundeffekte" data-sound-enabled ${sound.enabled ? 'checked' : ''}><span aria-hidden="true"></span></label></div>
      <label class="sound-volume-setting">
        <span class="settings-control-row"><span>Lautstärke</span><output data-sound-volume-output>${Math.round(sound.volume * 100)} %</output></span>
        <input type="range" min="0" max="100" step="1" value="${Math.round(sound.volume * 100)}" style="--aurora-volume:${Math.round(sound.volume * 100)}%" data-sound-volume ${sound.enabled ? '' : 'disabled'}>
      </label>
    </section>
  </div></div>`, '', 'Einstellungen', 'BLOBBA', 'profile-page primary-profile-page shared-main-layout settings-page', false)
  const themeOptions = app.querySelectorAll<HTMLInputElement>('input[name="app-theme"]')
  app.querySelector<HTMLSelectElement>('select[name="app-language"]')?.addEventListener('change', (event) => {
    setAppLanguage((event.currentTarget as HTMLSelectElement).value === 'en' ? 'en' : 'de')
  })
  const enabled = app.querySelector<HTMLInputElement>('[data-sound-enabled]')!
  const volume = app.querySelector<HTMLInputElement>('[data-sound-volume]')!
  const output = app.querySelector<HTMLOutputElement>('[data-sound-volume-output]')!
  themeOptions.forEach((option) => option.addEventListener('change', () => {
    if (!option.checked) return
    applyAppTheme(option.value as AppTheme)
    playSound('ui-confirm')
  }))
  enabled.addEventListener('change', () => {
    setSoundEffectsEnabled(enabled.checked)
    volume.disabled = !enabled.checked
    if (enabled.checked) playSound('ui-confirm')
  })
  volume.addEventListener('input', () => {
    const value = Number(volume.value)
    volume.style.setProperty('--aurora-volume', `${value}%`)
    setSoundEffectsVolume(value / 100)
    output.value = `${value} %`
  })
  volume.addEventListener('change', () => playSound('ui-confirm'))
}

function normalizeGameSearch(value: string) {
  return value.trim().toLocaleLowerCase('de-DE').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').replace(/[^a-z0-9]/g, '')
}

function loadFavoriteGameIds() {
  try {
    const stored = JSON.parse(localStorage.getItem(FAVORITE_GAMES_STORAGE_KEY) || '[]')
    const validIds = new Set<string>(HOME_GAMES.map((game) => game.id))
    return new Set<string>(Array.isArray(stored) ? stored.filter((id): id is string => typeof id === 'string' && validIds.has(id)) : [])
  } catch {
    return new Set<string>()
  }
}

function favoriteHeartMarkup(gameId: string) {
  const isFavorite = favoriteGameIds.has(gameId)
  return `<button class="favorite-heart-button${isFavorite ? ' is-favorite' : ''}" type="button" data-favorite-game="${gameId}" aria-label="${isFavorite ? 'Aus Favoriten entfernen' : 'Zu Favoriten hinzufügen'}" aria-pressed="${isFavorite}"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 20.4 3.7 12.7a5.2 5.2 0 0 1 7.4-7.3l.9.9.9-.9a5.2 5.2 0 0 1 7.4 7.3Z"></path></svg></button>`
}

function updateHomeFilters() {
  const normalizedQuery = normalizeGameSearch(homeSearchQuery)
  let visibleCount = 0
  HOME_GAMES.forEach((game) => {
    const searchableTerms = game.searchTerms.map(normalizeGameSearch)
    const matchesSearch = !normalizedQuery || searchableTerms.some((term) => term.includes(normalizedQuery))
    const matchesCategory = selectedHomeCategory === 'Alle' || (game.categories as readonly string[]).includes(selectedHomeCategory)
    const visible = matchesSearch && matchesCategory && (!favoritesOnly || favoriteGameIds.has(game.id))
    const tile = app.querySelector<HTMLElement>(`[data-home-game="${game.id}"]`)
    if (tile) tile.hidden = !visible
    if (visible) visibleCount += 1
    const heart = tile?.querySelector<HTMLButtonElement>('.favorite-heart-button')
    const isFavorite = favoriteGameIds.has(game.id)
    heart?.classList.toggle('is-favorite', isFavorite)
    heart?.setAttribute('aria-pressed', String(isFavorite))
    heart?.setAttribute('aria-label', isFavorite ? 'Aus Favoriten entfernen' : 'Zu Favoriten hinzufügen')
  })
  const filterButton = app.querySelector<HTMLButtonElement>('.favorites-filter-button')
  filterButton?.classList.toggle('is-active', favoritesOnly)
  filterButton?.setAttribute('aria-pressed', String(favoritesOnly))
  const emptyMessage = app.querySelector<HTMLElement>('.game-filter-empty')
  if (!emptyMessage) return
  emptyMessage.hidden = visibleCount > 0
  if (visibleCount === 0) {
    emptyMessage.textContent = favoritesOnly
      ? favoriteGameIds.size === 0 && !normalizedQuery && selectedHomeCategory === 'Alle' ? 'Noch keine Favoriten' : 'Keine passenden Favoriten'
      : normalizedQuery && selectedHomeCategory !== 'Alle' ? 'Kein passendes Spiel gefunden'
        : normalizedQuery ? 'Kein Spiel gefunden'
          : 'Keine Spiele in dieser Kategorie'
  }
  schedulePageScrollModeUpdate()
}

function updateCategoryMenu() {
  const menu = app.querySelector<HTMLElement>('.category-menu')
  const button = app.querySelector<HTMLButtonElement>('.categories-filter-button')
  const homePage = app.querySelector<HTMLElement>('.home-page')
  const label = button?.querySelector<HTMLElement>('.category-filter-label')
  const hasActiveCategory = selectedHomeCategory !== 'Alle'
  const nextLabel = hasActiveCategory ? selectedHomeCategory : 'Kategorien'
  if (menu) menu.hidden = !categoryMenuOpen
  homePage?.classList.toggle('is-category-menu-open', categoryMenuOpen)
  homePage?.classList.toggle('has-active-category', hasActiveCategory)
  button?.setAttribute('aria-expanded', String(categoryMenuOpen))
  button?.classList.toggle('is-active', hasActiveCategory)
  if (label && label.textContent !== nextLabel) {
    label.textContent = nextLabel
    label.animate(
      [
        { opacity: .35 },
        { opacity: 1 },
      ],
      { duration: 170, easing: 'ease-out' },
    )
  }
  app.querySelectorAll<HTMLButtonElement>('.category-chip').forEach((chip) => {
    const selected = chip.dataset.homeCategory === selectedHomeCategory
    chip.classList.toggle('is-selected', selected)
    chip.setAttribute('aria-pressed', String(selected))
  })
  schedulePageScrollModeUpdate()
}

function setupShell(content: string, backTarget: string, title = 'BLOBB-FAHRER', eyebrow = 'BLOBBA präsentiert', pageClass = '', centerTitle = true) {
  pendingKeyboardPositionCleanup?.()
  pendingKeyboardPositionCleanup = undefined
  const isGreenGameSelection = appTheme === 'green' && pageClass.includes('player-selection-blobben')
  const isGreenBlobbenSelection = isGreenGameSelection && !pageClass.includes('player-selection-busfahrer')
  const tvGameSelection = appTheme === 'aurora' && isTvBrowser() && pageClass.includes('player-selection-page')
  const useSharedStageTitle = !tvGameSelection && (centerTitle || pageClass.includes('primary-profile-page'))
  const tvLobbyTitle = tvGameSelection ? `<div class="tv-lobby-title"><h1>${title}</h1>${pageClass.includes('player-selection-blobben') ? '<div class="klatschen-global-rule">Sag nicht „Trinken“ – sag „blobben“.</div>' : ''}</div>` : ''
  const headerEnd = pageClass.includes('player-selection-page')
    ? `<div class="selection-utility-actions">
        <button class="selection-utility-button" type="button" data-setup-info aria-label="Spiel erklären" title="Spiel erklären">i</button>
        <button class="selection-utility-button" type="button" data-setup-rules aria-label="Spielregeln anpassen" title="Spielregeln anpassen">
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 7h10m4 0h2M4 17h2m4 0h10M14 4v6M6 14v6"></path></svg>
        </button>
      </div>`
    : '<span></span>'
  const fixedPlayerBackground = pageClass.includes('player-selection-page')
    ? '<div class="player-selection-background" aria-hidden="true"></div>'
    : ''
  document.body.classList.toggle('page-player-selection', pageClass.includes('player-selection-page'))
  const zoomLayerStart = pageClass.includes('player-selection-page') ? '<div class="player-selection-zoom-layer">' : ''
  const zoomLayerEnd = pageClass.includes('player-selection-page')
    ? '<div class="player-selection-bottom-spacer" aria-hidden="true"></div></div>'
    : ''
  app.innerHTML = `<main class="busfahrer-page setup-page ${pageClass}${tvGameSelection ? ' tv-game-lobby' : ''}">${fixedPlayerBackground}${zoomLayerStart}<div class="busfahrer-shell setup-shell">
    <header class="busfahrer-header"><button class="back-button bus-back blobba-nav-action${pageClass.includes('player-selection-page') ? ' header-icon-button' : ''}" type="button" data-setup-back aria-label="Zurück" title="Zurück">${pageClass.includes('player-selection-page') ? headerIcon('back') : '← Zurück'}</button>${tvGameSelection ? tvLobbyTitle : isGreenGameSelection ? `<div class="blobben-selection-heading"><h1>${title}</h1></div>` : useSharedStageTitle ? (pageClass.includes('primary-profile-page') ? `<h1 class="aurora-personal-heading">${title}</h1><span class="aurora-legacy-heading-space"></span>` : '<span></span>') : `<div><p>${eyebrow}</p><h1>${title}</h1></div>`}${headerEnd}</header>
    ${isGreenBlobbenSelection ? '<div class="klatschen-global-rule">Sag nicht „Trinken“ – sag „blobben“.</div>' : isGreenGameSelection ? '<div class="klatschen-global-rule busfahrer-rule-spacer" aria-hidden="true">&nbsp;</div>' : ''}
    <section class="setup-stage"><div class="setup-stack">${useSharedStageTitle && !isGreenGameSelection ? `<h1 class="setup-title">${title}</h1>` : ''}${content}</div></section>
  </div>${zoomLayerEnd}</main>`
  if (pageClass.includes('player-selection-page')) initializePlayerPinchTransform()
  app.querySelector<HTMLButtonElement>('[data-setup-back]')!.addEventListener('click', () => {
    if (isPageTransitionRunning) return
    playSound('ui-back')
    if ((pageClass.includes('player-selection-page') && !backTarget) || pageClass.includes('primary-profile-page') || pageClass.includes('settings-page')) void navigateWithHorizontalSlide(backTarget, 'back')
    else window.location.hash = backTarget
  })
}

function renderModeMenu() {
  const preservedPageScrollTop = app.querySelector<HTMLElement>('.player-selection-page')?.scrollTop ?? 0
  const gameLayoutClass = activeGame === 'klatschen'
    ? 'player-selection-blobben'
    : appTheme === 'green' ? 'player-selection-busfahrer player-selection-blobben' : 'player-selection-busfahrer'
  const useSeparateSetupTitle = true
  const setupPanel = `<div class="setup-panel setup-game-panel">
    ${appTheme === 'green' && !onlineAvailable() ? '' : renderModeSwitch()}
    ${setupMode === 'offline' ? renderOfflineSetupContent() : renderOnlineSetupContent()}
  </div>`
  setupShell(`${setupPanel}${renderOnlineModal()}${renderSetupUtilityModal()}`, '', gameTitle(), 'BLOBBA präsentiert', `player-selection-page ${gameLayoutClass}${appTheme === 'aurora' ? ' aurora-player-lobby' : ''}`, useSeparateSetupTitle)
  const renderedShell = app.querySelector<HTMLElement>('.player-selection-page .setup-shell')
  if (renderedShell && getKeyboardHeight() > 40) renderedShell.closest('.player-selection-page')?.classList.add('is-player-keyboard-open')
  const renderedPage = app.querySelector<HTMLElement>('.player-selection-page')
  if (renderedPage) {
    applyPlayerSelectionSpacers(renderedPage)
    renderedPage.scrollTop = preservedPageScrollTop
    bindPlayerSelectionScrollState(renderedPage)
  }
  app.querySelector<HTMLButtonElement>('[data-add-player]')?.replaceChildren('+ Spieler')
  bindSetupModeSwitch()
  setupMode === 'offline' ? bindOfflineSetup() : bindOnlineSetup()
  bindOnlineModal()
  bindSetupUtilityActions()
  expandPlayerSelectionFrameForContent()
  showBlobbenResumeConfirmation()
}

function renderSetupUtilityModal() {
  if (!setupUtilityModal) return ''
  const gameName = gameTitle()
  if (setupUtilityModal === 'info') {
    const content = activeGame === 'busfahrer'
      ? `<ol><li>Beantwortet nacheinander vier Kartenfragen.</li><li>Baut anschließend gemeinsam die Pyramide ab.</li><li>Die Person mit den meisten Karten fährt zum Schluss Bus.</li></ol>`
      : `<ol><li>Tippt auf den Kartenkreis und zieht reihum eine Karte.</li><li>Führt die angezeigte Aktion direkt aus.</li><li>Aktionskarten bleiben sichtbar, bis sie eingesetzt oder ersetzt werden.</li></ol>`
    return `<div class="setup-modal-backdrop setup-utility-backdrop" data-close-setup-utility>
      <article class="setup-modal setup-utility-modal" role="dialog" aria-modal="true" aria-labelledby="setup-utility-title">
        <button class="setup-utility-close" type="button" data-close-setup-utility aria-label="Schließen">×</button>
        <p class="eyebrow">${gameName}</p><h2 id="setup-utility-title">So funktioniert’s</h2>
        <div class="setup-info-copy">${content}<p>Trinkt verantwortungsvoll. Jede Aufgabe funktioniert selbstverständlich auch alkoholfrei.</p></div>
      </article>
    </div>`
  }
  if (activeGame === 'busfahrer') {
    const options: Array<{ id: BusfahrerDifficulty; label: string; copy: string }> = [
      { id: 'locker', label: 'Locker', copy: '4 Karten in der Bus-Runde' },
      { id: 'standard', label: 'Standard', copy: '5 Karten · empfohlen' },
      { id: 'hart', label: 'Hart', copy: '6 Karten in der Bus-Runde' },
    ]
    return `<div class="setup-modal-backdrop setup-utility-backdrop" data-close-setup-utility>
      <article class="setup-modal setup-utility-modal" role="dialog" aria-modal="true" aria-labelledby="setup-utility-title">
        <button class="setup-utility-close" type="button" data-close-setup-utility aria-label="Schließen">×</button>
        <p class="eyebrow">${gameName}</p><h2 id="setup-utility-title">Spielregeln</h2>
        <div class="difficulty-options">${options.map((option) => `<button class="difficulty-option${busfahrerDifficulty === option.id ? ' is-selected' : ''}" type="button" data-bus-difficulty="${option.id}" aria-pressed="${busfahrerDifficulty === option.id}"><strong>${option.label}</strong><span>${option.copy}</span></button>`).join('')}</div>
        <button class="game-button primary" type="button" data-save-setup-rules>Übernehmen</button>
      </article>
    </div>`
  }
  if (cardRulesView === 'customize') {
    const editingPreset = editingCardPresetId ? customCardPresets.find(({ id }) => id === editingCardPresetId) : null
    const duplicatePreset = matchingCustomCardPreset(cardRulesDraft, editingCardPresetId)
    return `<div class="setup-modal-backdrop setup-utility-backdrop" data-close-setup-utility>
      <article class="setup-modal setup-utility-modal setup-card-rules-modal is-customizing" role="dialog" aria-modal="true" aria-labelledby="setup-utility-title">
        <div class="card-customize-top">
          <div class="card-customize-header">
            <button type="button" class="card-header-action card-back-action" data-card-customize-back>← Zurück</button>
            <h2 id="setup-utility-title">Individuell gestalten</h2>
            <button type="button" class="card-header-action card-save-action" data-open-card-save ${duplicatePreset && !editingPreset ? 'disabled' : ''}>${duplicatePreset && !editingPreset ? 'Gespeichert' : 'Speichern'}</button>
          </div>
          ${editingPreset ? `<p class="card-draft-status">Du bearbeitest „${escapeHtml(editingPreset.name)}“.</p>` : duplicatePreset ? `<p class="card-draft-status is-duplicate">Diese Kartenverteilung hast du bereits als „${escapeHtml(duplicatePreset.name)}“ gespeichert.</p>` : ''}
        </div>
      <div class="card-count-list">${klatschenCardGroups.map(({ title }) => `<div class="card-count-row"><span>${escapeHtml(title)}</span><div><button type="button" data-card-count-title="${escapeHtml(title)}" data-card-count-delta="-1" aria-label="${escapeHtml(title)} reduzieren">−</button><output>${cardRulesDraft[title] ?? 0}</output><button type="button" data-card-count-title="${escapeHtml(title)}" data-card-count-delta="1" aria-label="${escapeHtml(title)} erhöhen">+</button></div></div>`).join('')}</div>
        ${cardPresetNameDialogOpen ? renderCardPresetNameDialog() : ''}
      </article>
    </div>`
  }
  const fixedPresets: Array<{ id: CardPresetId; label: string; copy: string }> = [
    { id: 'relaxed', label: 'Locker', copy: 'Weniger Karten, entspannter Einstieg' },
    { id: 'classic', label: 'Klassisch', copy: 'Die bewährte Standardverteilung' },
    { id: 'party', label: 'Party', copy: 'Mehr Aktionen, längere Runde' },
    { id: 'chaos', label: 'Chaos', copy: 'Unberechenbar und abwechslungsreich' },
  ]
  return `<div class="setup-modal-backdrop setup-utility-backdrop" data-close-setup-utility>
    <article class="setup-modal setup-utility-modal setup-card-rules-modal" role="dialog" aria-modal="true" aria-labelledby="setup-utility-title">
      <button class="setup-utility-close" type="button" data-close-setup-utility aria-label="Schließen">×</button>
      <p class="eyebrow">${gameName}</p><h2 id="setup-utility-title">Kartenhäufigkeit</h2>
      <section class="card-preset-picker"><h3>Spielstil wählen</h3>
        <div class="card-preset-grid">${fixedPresets.map(({ id, label, copy }) => `<button type="button" class="card-preset-option${selectedCardPreset.type === 'fixed' && selectedCardPreset.id === id ? ' is-selected' : ''}" data-card-preset="${id}" aria-pressed="${selectedCardPreset.type === 'fixed' && selectedCardPreset.id === id}"><strong>${label}</strong><span>${copy}</span></button>`).join('')}</div>
        ${customCardPresets.length ? `<div class="custom-card-presets"><div class="custom-card-presets-heading"><h3>Eigene Einstellungen</h3><span>${customCardPresets.length} / 3</span></div>${customCardPresets.map((preset) => `<div class="custom-card-preset player-row${selectedCardPreset.type === 'custom' && selectedCardPreset.id === preset.id ? ' is-selected' : ''}"><button type="button" class="custom-card-preset-icon" data-edit-custom-preset="${preset.id}" aria-label="${escapeHtml(preset.name)} bearbeiten" title="${escapeHtml(preset.name)} bearbeiten"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="m4 20 4.3-1 10.4-10.4a2.1 2.1 0 0 0-3-3L5.3 16 4 20Zm10.2-12.9 2.7 2.7"></path></svg></button><button type="button" class="custom-card-preset-select" data-select-custom-preset="${preset.id}" aria-pressed="${selectedCardPreset.type === 'custom' && selectedCardPreset.id === preset.id}"><strong>${escapeHtml(preset.name)}</strong></button><button type="button" class="player-remove delete-card-preset" data-delete-custom-preset="${preset.id}" aria-label="${escapeHtml(preset.name)} löschen" title="${escapeHtml(preset.name)} löschen"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3m3 0-1 14H7L6 7m4 4v6m4-6v6"></path></svg></button></div>`).join('')}</div>` : ''}
        <button type="button" class="customize-card-rules" data-customize-card-rules ${customCardPresets.length >= 3 ? 'disabled' : ''}><svg aria-hidden="true" viewBox="0 0 24 24"><path d="m4 20 4.3-1 10.4-10.4a2.1 2.1 0 0 0-3-3L5.3 16 4 20Zm10.2-12.9 2.7 2.7"></path></svg><strong>${customCardPresets.length >= 3 ? 'Maximal 3 Einstellungen' : 'Individuell gestalten'}</strong><span aria-hidden="true">${customCardPresets.length >= 3 ? '✓' : '›'}</span></button>
      </section>
      ${activeGame === 'klatschen' ? usedCardReviewSettingMarkup(localStorage.getItem('blobba-blobben-used-card-review') !== 'false', 'data-blobben-used-review') : ''}
      <button class="game-button primary" type="button" data-save-setup-rules>Übernehmen</button>
      ${cardPresetPendingDeleteId ? renderCardPresetDeleteDialog(cardPresetPendingDeleteId) : ''}
    </article>
  </div>`
}

function renderCardPresetNameDialog() {
  const editing = Boolean(editingCardPresetId)
  const selected = editing ? customCardPresets.find(({ id }) => id === editingCardPresetId) : null
  return `<div class="card-name-dialog-backdrop">
    <form class="card-name-dialog" data-card-preset-form>
      <h3>Einstellung speichern</h3>
      <label>Name der Einstellung<input name="presetName" data-card-preset-name maxlength="24" value="${escapeHtml(selected?.name ?? '')}" placeholder="z. B. Freitagsparty" autocomplete="off"></label>
      ${cardPresetFormMessage ? `<p class="card-preset-form-message" role="alert">${escapeHtml(cardPresetFormMessage)}</p>` : ''}
      <div class="card-dialog-actions"><button type="submit">Speichern</button><button type="button" class="card-dialog-cancel" data-cancel-card-save>Zurück</button></div>
    </form>
  </div>`
}

function renderCardPresetDeleteDialog(presetId: string) {
  const preset = customCardPresets.find(({ id }) => id === presetId)
  if (!preset) return ''
  return `<div class="card-name-dialog-backdrop">
    <div class="card-name-dialog card-delete-dialog" role="alertdialog" aria-modal="true" aria-labelledby="card-delete-title" aria-describedby="card-delete-copy">
      <h3 id="card-delete-title">Einstellung löschen?</h3>
      <p id="card-delete-copy">Möchtest du „${escapeHtml(preset.name)}“ wirklich löschen?</p>
      <div class="card-dialog-actions card-delete-actions"><button type="button" data-cancel-card-delete>Zurück</button><button type="button" class="confirm-card-delete" data-confirm-card-delete="${preset.id}">Löschen</button></div>
    </div>
  </div>`
}

function bindSetupUtilityActions() {
  app.querySelector<HTMLButtonElement>('[data-setup-info]')?.addEventListener('click', () => {
    playSound('ui-click')
    setupUtilityModal = 'info'
    renderModeMenu()
  })
  app.querySelector<HTMLButtonElement>('[data-setup-rules]')?.addEventListener('click', () => {
    playSound('ui-click')
    setupRulesSnapshot = { difficulty: busfahrerDifficulty, cardCounts: { ...blobbenCardCounts } }
    cardRulesView = 'presets'
    cardPresetNameDialogOpen = false
    cardPresetFormMessage = ''
    cardPresetPendingDeleteId = null
    editingCardPresetId = null
    setupUtilityModal = 'rules'
    renderModeMenu()
  })
  app.querySelectorAll<HTMLElement>('[data-close-setup-utility]').forEach((element) => element.addEventListener('click', (event) => {
    if (event.target !== element && element.classList.contains('setup-utility-backdrop')) return
    if (activeGame === 'klatschen' && cardRulesView === 'customize' && cardRulesDraftIsDirty() && !window.confirm('Änderungen verwerfen?')) return
    if (setupRulesSnapshot) {
      busfahrerDifficulty = setupRulesSnapshot.difficulty
      blobbenCardCounts = setupRulesSnapshot.cardCounts
      setupRulesSnapshot = null
    }
    setupUtilityModal = null
    renderModeMenu()
  }))
  app.querySelectorAll<HTMLButtonElement>('[data-bus-difficulty]').forEach((button) => button.addEventListener('click', () => {
    busfahrerDifficulty = button.dataset.busDifficulty as BusfahrerDifficulty
    renderModeMenu()
  }))
  app.querySelectorAll<HTMLButtonElement>('[data-card-count-delta]').forEach((button) => button.addEventListener('click', () => {
    const title = button.dataset.cardCountTitle!
    if (appTheme !== 'green' && appTheme !== 'aurora') {
      cardRulesDraft[title] = Math.max(0, Math.min(12, (cardRulesDraft[title] ?? 0) + Number(button.dataset.cardCountDelta)))
      renderModeMenu()
      return
    }
    const delta = button.dataset.cardCountDelta!
    const list = button.closest<HTMLElement>('.card-count-list')
    const modal = button.closest<HTMLElement>('.setup-card-rules-modal')
    const listScrollTop = list?.scrollTop ?? 0
    const modalScrollTop = modal?.scrollTop ?? 0
    const buttonTop = button.getBoundingClientRect().top
    const restoreFocus = document.activeElement === button
    cardRulesDraft[title] = Math.max(0, Math.min(12, (cardRulesDraft[title] ?? 0) + Number(button.dataset.cardCountDelta)))
    renderModeMenu()
    const newModal = app.querySelector<HTMLElement>('.setup-card-rules-modal.is-customizing')
    const newList = newModal?.querySelector<HTMLElement>('.card-count-list')
    const newButton = Array.from(newList?.querySelectorAll<HTMLButtonElement>('[data-card-count-delta]') ?? [])
      .find((candidate) => candidate.dataset.cardCountTitle === title && candidate.dataset.cardCountDelta === delta)
    if (newModal) newModal.scrollTop = modalScrollTop
    if (newList) {
      newList.scrollTop = listScrollTop
      if (newButton) newList.scrollTop += newButton.getBoundingClientRect().top - buttonTop
    }
    if (restoreFocus) newButton?.focus({ preventScroll: true })
  }))
  app.querySelector<HTMLInputElement>('[data-blobben-used-review]')?.addEventListener('change', (event) => {
    localStorage.setItem('blobba-blobben-used-card-review', String((event.currentTarget as HTMLInputElement).checked))
  })
  app.querySelectorAll<HTMLButtonElement>('[data-card-preset]').forEach((button) => button.addEventListener('click', () => {
    selectedCardPreset = { type: 'fixed', id: button.dataset.cardPreset as CardPresetId }
    renderModeMenu()
  }))
  app.querySelectorAll<HTMLButtonElement>('[data-select-custom-preset]').forEach((button) => button.addEventListener('click', () => {
    selectedCardPreset = { type: 'custom', id: button.dataset.selectCustomPreset! }
    renderModeMenu()
  }))
  app.querySelector<HTMLButtonElement>('[data-customize-card-rules]')?.addEventListener('click', () => {
    editingCardPresetId = null
    cardRulesDraft = { ...CARD_PRESETS.classic }
    cardRulesDraftBaseline = { ...cardRulesDraft }
    cardRulesView = 'customize'
    renderModeMenu()
  })
  app.querySelectorAll<HTMLButtonElement>('[data-edit-custom-preset]').forEach((button) => button.addEventListener('click', () => {
    const preset = customCardPresets.find(({ id }) => id === button.dataset.editCustomPreset)
    if (!preset) return
    editingCardPresetId = preset.id
    cardRulesDraft = { ...preset.cardCounts }
    cardRulesDraftBaseline = { ...cardRulesDraft }
    cardRulesView = 'customize'
    renderModeMenu()
  }))
  app.querySelector<HTMLButtonElement>('[data-card-customize-back]')?.addEventListener('click', () => {
    if (cardRulesDraftIsDirty() && !window.confirm('Änderungen verwerfen?')) return
    cardRulesView = 'presets'
    cardPresetNameDialogOpen = false
    editingCardPresetId = null
    renderModeMenu()
  })
  app.querySelector<HTMLButtonElement>('[data-open-card-save]')?.addEventListener('click', () => {
    cardPresetNameDialogOpen = true
    cardPresetNameHasBeenTapped = false
    cardPresetFormMessage = customCardPresets.length >= 3 && !editingCardPresetId
      ? 'Du kannst maximal drei eigene Einstellungen speichern. Lösche zuerst eine bestehende Einstellung.'
      : ''
    renderModeMenu()
  })
  app.querySelector<HTMLInputElement>('[data-card-preset-name]')?.addEventListener('click', (event) => {
    const input = event.currentTarget as HTMLInputElement
    if (!cardPresetNameHasBeenTapped) {
      input.select()
      cardPresetNameHasBeenTapped = true
      return
    }
    input.setSelectionRange(input.value.length, input.value.length)
  })
  app.querySelector<HTMLButtonElement>('[data-cancel-card-save]')?.addEventListener('click', () => {
    cardPresetNameDialogOpen = false
    cardPresetFormMessage = ''
    renderModeMenu()
  })
  app.querySelector<HTMLFormElement>('[data-card-preset-form]')?.addEventListener('submit', (event) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget as HTMLFormElement)
    const name = String(form.get('presetName') ?? '').trim().slice(0, 24)
    if (!name) {
      cardPresetFormMessage = 'Bitte gib einen Namen ein.'
      renderModeMenu()
      return
    }
    const editingId = editingCardPresetId
    if (customCardPresets.some((preset) => preset.name.toLocaleLowerCase('de') === name.toLocaleLowerCase('de') && preset.id !== editingId)) {
      cardPresetFormMessage = 'Eine Einstellung mit diesem Namen existiert bereits.'
      renderModeMenu()
      return
    }
    const duplicatePreset = matchingCustomCardPreset(cardRulesDraft, editingId)
    if (duplicatePreset) {
      cardPresetFormMessage = `Diese Kartenverteilung hast du bereits als „${duplicatePreset.name}“ gespeichert.`
      renderModeMenu()
      return
    }
    if (editingId) {
      customCardPresets = customCardPresets.map((preset) => preset.id === editingId ? { ...preset, name, cardCounts: { ...cardRulesDraft }, updatedAt: Date.now() } : preset)
      selectedCardPreset = { type: 'custom', id: editingId }
    } else {
      if (customCardPresets.length >= 3) {
        cardPresetFormMessage = 'Du kannst maximal drei eigene Einstellungen speichern. Lösche zuerst eine bestehende Einstellung.'
        renderModeMenu()
        return
      }
      const id = crypto.randomUUID?.() ?? `card-preset-${Date.now()}`
      customCardPresets = [...customCardPresets, { id, name, cardCounts: { ...cardRulesDraft }, createdAt: Date.now(), updatedAt: Date.now() }]
      selectedCardPreset = { type: 'custom', id }
    }
    saveCustomCardPresets()
    cardRulesDraftBaseline = { ...cardRulesDraft }
    cardPresetNameDialogOpen = false
    cardPresetFormMessage = ''
    cardRulesView = 'presets'
    editingCardPresetId = null
    playSound('ui-confirm')
    renderModeMenu()
  })
  app.querySelectorAll<HTMLButtonElement>('[data-delete-custom-preset]').forEach((button) => button.addEventListener('click', () => {
    const id = button.dataset.deleteCustomPreset!
    if (!customCardPresets.some((entry) => entry.id === id)) return
    cardPresetPendingDeleteId = id
    renderModeMenu()
  }))
  app.querySelector<HTMLButtonElement>('[data-cancel-card-delete]')?.addEventListener('click', () => {
    cardPresetPendingDeleteId = null
    renderModeMenu()
  })
  app.querySelector<HTMLButtonElement>('[data-confirm-card-delete]')?.addEventListener('click', (event) => {
    const id = (event.currentTarget as HTMLButtonElement).dataset.confirmCardDelete!
    customCardPresets = customCardPresets.filter((entry) => entry.id !== id)
    if (selectedCardPreset.type === 'custom' && selectedCardPreset.id === id) selectedCardPreset = { type: 'fixed', id: 'classic' }
    saveCustomCardPresets()
    cardPresetPendingDeleteId = null
    playSound('ui-confirm')
    renderModeMenu()
  })
  app.querySelector<HTMLButtonElement>('[data-save-setup-rules]')?.addEventListener('click', () => {
    if (activeGame === 'klatschen') blobbenCardCounts = selectedCardCounts()
    if (activeGame === 'klatschen' && Object.values(blobbenCardCounts).every((count) => count === 0)) {
      const firstTitle = klatschenCardGroups[0]?.title
      if (firstTitle) blobbenCardCounts[firstTitle] = 1
    }
    saveGameRules()
    setupRulesSnapshot = null
    playSound('ui-confirm')
    setupUtilityModal = null
    renderModeMenu()
  })
}

function expandPlayerSelectionFrameForContent() {
  const page = app.querySelector<HTMLElement>('.player-selection-page')
  const panel = page?.querySelector<HTMLElement>('.setup-game-panel')
  const content = panel?.querySelector<HTMLElement>('.offline-panel, .online-panel')
  if (!page || !panel || !content) return
  if (panel.classList.contains('shared-main-panel')) {
    page.classList.remove('is-content-expanded')
    schedulePlayerSelectionScrollState()
    return
  }
  panel.style.setProperty('--selection-collapsed-height', `${Math.ceil(panel.getBoundingClientRect().height)}px`)
  page.classList.add('is-content-expanded')
  schedulePlayerSelectionScrollState()
}

function renderModeSwitch() {
  return `<div class="setup-mode-switch" aria-label="Spielmodus">
    <button class="game-button ${setupMode === 'offline' ? 'primary is-active' : 'is-inactive'}" type="button" data-setup-mode="offline" aria-pressed="${setupMode === 'offline'}">Offline</button>
    <button class="game-button ${setupMode === 'online' ? 'primary is-active' : 'is-inactive'}" type="button" data-setup-mode="online" aria-pressed="${setupMode === 'online'}">Online</button>
  </div>`
}

function renderLobbyHeading(title: string, count: number | null) {
  if (appTheme !== 'aurora') return `<h2>${title}</h2>`
  return `<div class="aurora-roster-heading"><h2>${title}</h2>${count === null ? '' : `<span class="aurora-roster-count" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3"/><path d="M3 19v-2a6 6 0 0 1 12 0v2M17 5a3 3 0 0 1 0 6m4 8v-2a6 6 0 0 0-3-5"/></svg><span data-aurora-roster-count>${count}</span></span>`}</div>`
}

function renderOfflineSetupContent() {
  return `<section class="offline-panel" aria-label="Offline-Spieler">
    ${renderLobbyHeading('Spieler', players.length)}
    ${renderPlayerTable(players, { editable: true, canRemove: true, sortable: appTheme === 'green' || appTheme === 'aurora' })}
    <button class="game-button setup-add-player" type="button" data-add-player>+ Spieler hinzufÃ¼gen</button>
    <div class="lobby-round-actions">
      <button class="game-button setup-resume-game" type="button" data-resume-game ${hasLastOfflineGame() ? '' : 'disabled'}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11a9 9 0 1 1 2.6 6.4M3 5v6h6"/><path d="M12 7v5l3 2"/></svg><span>Spiel fortsetzen</span></button>
      <button class="game-button primary setup-start-game" type="button" data-start-game>Spiel starten</button>
    </div>
  </section>${renderPlayerAvatarEditor()}`
}

function renderOnlineSetupContent() {
  const isReady = onlineAvailable()
  const isLoggedIn = Boolean(currentUser())
  const groupMatches = isLoggedIn && onlineGroup.joined && onlineGroup.gameKey === activeGame
  const canStart = groupMatches && onlineGroup.isHost && onlineGroup.players.length >= 2 && onlineGroup.status === 'lobby' && !onlineStarting
  const link = groupMatches ? inviteUrl(onlineGroup.inviteCode, activeGame) : ''
  const invitation = pendingInviteCode && !groupMatches
  const invitationKnownLobby = Boolean(invitation && pendingSlotInvitation?.code === pendingInviteCode && pendingSlotInvitation.details.status === 'lobby')
  const askIdentity = !invitation || invitationKnownLobby
  const identity = currentOnlineProfile()
  const disabled = !authStateLoaded || onlineJoining ? 'disabled' : ''
  return `<section class="online-panel" aria-label="Online-Gruppe">
    ${renderLobbyHeading(invitation ? 'Du wurdest eingeladen' : 'Online-Gruppe', groupMatches ? onlineGroup.players.length : null)}
    ${!isReady ? '<p class="setup-copy">Der Online-Dienst ist noch nicht verfügbar. Offline kannst du weiterhin spielen.</p>' : ''}
    ${isReady && !groupMatches ? `<p class="setup-copy">${askIdentity ? (hasPermanentAccount() ? 'Wähle deinen Spielernamen und dein Profilbild.' : 'Spiele direkt als Gast. Wähle deinen Namen und ein freies Profilbild.') : 'Öffne die Einladung. Wenn die Partie bereits läuft, wählst du gleich deinen vorhandenen Spieler aus.'}</p>
      ${askIdentity ? `<div class="player-table online-identity-table">
        <div class="player-row" data-player-row="online-identity">
          <button type="button" class="player-avatar-trigger" data-online-avatar-edit aria-label="Profilbild auswählen" title="Profilbild auswählen" ${disabled}>${playerAvatarMarkup({ avatarId: identity.avatarId, name: identity.name || 'Gast', avatarColor: avatarColor(identity.avatarId) })}${identity.avatarId ? '' : '<span class="online-avatar-plus" aria-hidden="true">+</span>'}</button>
          <div class="online-identity-name"><button type="button" class="online-avatar-prompt" data-online-avatar-edit ${disabled}>${identity.avatarId ? 'Profilbild ändern' : 'Profilbild auswählen *'}</button><label for="online-player-name" class="online-name-label">Dein Spielername</label>
          <input class="player-entry-input is-active-player-input" id="online-player-name" name="online-player-name" type="text" value="${escapeHtml(identity.name)}" maxlength="24" autocomplete="nickname" placeholder="Name eingeben" required ${disabled}></div>
        </div>
      </div>` : ''}
      <div class="online-actions">
        ${invitation ? `<button class="game-button primary" type="button" data-online-accept-invite ${disabled}>${onlineJoining ? 'Einladung wird geöffnet …' : 'Einladung annehmen'}</button>`
          : `<button class="game-button primary" type="button" data-online-create ${disabled}>${onlineJoining ? 'Verbinden …' : 'Gruppe erstellen'}</button>
          <button class="game-button" type="button" data-online-join ${disabled}>Gruppe beitreten</button>`}
      </div>
      ${invitation ? '<button class="game-button online-secondary-action" type="button" data-online-dismiss-invite>Andere Gruppe</button>' : ''}
    ` : ''}
    ${groupMatches ? `<div class="online-group-tools"><button class="game-button setup-invite-button" type="button" data-online-invite>Einladen</button><button class="game-button" type="button" data-online-leave>Gruppe verlassen</button></div>
      <div class="online-invite-link"><input class="setup-text-input" value="${escapeHtml(link)}" readonly aria-label="Einladungslink"><button class="game-button" type="button" data-copy-invite>Kopieren</button><a class="game-button online-share-button" href="https://wa.me/?text=${encodeURIComponent(link)}" target="_blank" rel="noreferrer">WhatsApp</a></div>
      ${renderPlayerTable(onlineGroup.players, { editable: false, canRemove: onlineGroup.isHost, lockedPlayerId: currentUser()?.id })}` : ''}
    ${onlineNotice ? `<p class="setup-copy" role="status">${escapeHtml(onlineNotice)}</p>` : ''}
    ${groupMatches && onlineGroup.players.length < 2 ? '<p class="setup-copy">Lade mindestens einen Mitspieler ein.</p>' : ''}
    ${groupMatches ? `<button class="game-button primary setup-start-game" type="button" data-start-game ${canStart ? '' : 'disabled'}>${onlineGroup.isHost ? 'Spiel starten' : 'Warten auf Host'}</button>` : ''}
  </section>`
}

function renderPlayerTable(playerList: SetupPlayer[], options: { editable: boolean; canRemove: boolean; inGame?: boolean; lockedPlayerId?: string; reorderLockedId?: string; sortable?: boolean }) {
  return `<div class="player-table" role="list">${playerList.map((player, index) => `<div class="player-row" role="listitem" data-player-row="${escapeHtml(player.id)}">
    ${options.editable
      ? `<button class="player-avatar-trigger" type="button" data-edit-player-avatar="${escapeHtml(player.id)}" aria-label="Profilbild von ${escapeHtml(player.name.trim() || defaultPlayerName(index + 1))} ändern" title="Profilbild ändern">${playerAvatarMarkup(player)}</button>`
      : playerAvatarMarkup(player)}
    ${options.editable
      ? options.sortable ? `<div class="player-name-with-handle">${playerNameInputMarkup(player, index, options.inGame)}<button type="button" class="player-reorder-handle" data-player-reorder aria-label="${escapeHtml(player.name.trim() || defaultPlayerName(index + 1))} verschieben" title="Gedrückt halten und verschieben" ${player.id === options.reorderLockedId ? 'disabled' : ''}><svg class="player-reorder-dots" viewBox="0 0 16 22" aria-hidden="true"><circle cx="5" cy="5" r="2"/><circle cx="11" cy="5" r="2"/><circle cx="5" cy="11" r="2"/><circle cx="11" cy="11" r="2"/><circle cx="5" cy="17" r="2"/><circle cx="11" cy="17" r="2"/></svg></button></div>` : playerNameInputMarkup(player, index, options.inGame)
      : `<strong class="player-name">${escapeHtml(player.name.trim() || defaultPlayerName(index + 1))}</strong>`}
    ${options.canRemove ? removePlayerButtonMarkup(player.id, playerList.length === 1 || player.id === options.lockedPlayerId) : ''}
  </div>`).join('')}</div>`
}

function removePlayerButtonMarkup(playerId: string, disabled: boolean) {
  return `<button class="player-remove" type="button" data-remove-player="${escapeHtml(playerId)}" aria-label="Spieler entfernen" title="Spieler entfernen" ${disabled ? 'disabled' : ''}><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3m3 0-1 14H7L6 7m4 4v6m4-6v6"></path></svg></button>`
}

function renderPlayerAvatarEditor() {
  const player = players.find((item) => item.id === avatarEditorPlayerId)
  if (!player) return ''
  return renderPlayerAvatarEditorMarkup(player)
}

function renderPlayerAvatarEditorMarkup(player: SetupPlayer) {
  return `<div class="setup-modal-backdrop player-avatar-modal" role="dialog" aria-modal="true" aria-labelledby="player-avatar-title">
    <div class="setup-modal player-avatar-dialog">
      <h2 id="player-avatar-title">Profilbild für ${escapeHtml(player.name)}</h2>
      <div class="avatar-choice-grid">${visibleAvatarOptions().map((avatar) => {
        const selected = visibleAvatarId(player.avatarId) === avatar.id
        return `<button class="avatar-choice ${selected ? 'is-selected' : ''}" type="button" data-player-avatar-id="${avatar.id}" aria-label="${avatar.label}" aria-pressed="${selected}"><span class="avatar-choice-visual" style="--avatar-ring:${avatar.color}">${avatarVisualMarkup(avatar.id)}</span>${appTheme === 'aurora' ? `<span class="aurora-skin-label">${avatar.label}</span>` : ''}</button>`
      }).join('')}</div>
      <button class="game-button" type="button" data-close-player-avatar>Schließen</button>
    </div>
  </div>`
}

function playerNameInputMarkup(player: SetupPlayer, index: number, inGame = false) {
  const safeId = player.id.replace(/[^a-zA-Z0-9_-]/g, '-')
  return `<input class="player-entry-input${inGame ? ' is-active-player-input' : ''}" id="blobba-entry-${safeId}" name="blobba-entry" type="text" data-player-entry="${escapeHtml(player.id)}" value="${escapeHtml(player.name.trim() ? player.name : defaultPlayerName(index + 1))}" maxlength="24" autocomplete="off" autocorrect="off" autocapitalize="words" spellcheck="false" inputmode="text" tabindex="${inGame || activePlayerInputId === player.id ? '0' : '-1'}" aria-label="Spieler ${index + 1} bearbeiten">`
}

function renderOnlineModal() {
  if (!activeOnlineModal) return ''
  if (activeOnlineModal === 'claim-slot' && pendingSlotInvitation) {
    const { details } = pendingSlotInvitation
    return `<div class="setup-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="online-slot-title">
      <div class="setup-modal hybrid-slot-dialog">
        <h2 id="online-slot-title">Welcher Spieler bist du?</h2>
        <p class="setup-copy">Die Partie läuft bereits. Wähle einen noch nicht verbundenen Spieler – seine Karten und sein Spielstand bleiben genau wie bisher.</p>
        <div class="hybrid-slot-list">${details.slots.map((slot) => hybridSlotButton(slot, 'data-claim-online-slot', 'Das bin ich', onlineJoining)).join('')}</div>
        ${details.slots.length ? '' : '<p class="setup-copy">Aktuell ist kein Spieler frei. Vielleicht liegt noch eine Karte offen oder alle Spieler sind verbunden.</p>'}
        ${onlineNotice ? `<p class="setup-copy" role="status">${escapeHtml(onlineNotice)}</p>` : ''}
        <div class="modal-actions"><button class="game-button" type="button" data-modal-close ${onlineJoining ? 'disabled' : ''}>Zurück</button><button class="game-button" type="button" data-refresh-online-slots ${onlineJoining ? 'disabled' : ''}>Aktualisieren</button></div>
      </div>
    </div>`
  }
  if (activeOnlineModal === 'guest-avatar') {
    const selectedId = currentOnlineProfile().avatarId
    const reserved = reservedOnlineAvatarIds()
    const choices = onlineAvatarPickerOptions()
    return `<div class="setup-modal-backdrop player-avatar-modal" role="dialog" aria-modal="true" aria-labelledby="online-avatar-title">
      <div class="setup-modal player-avatar-dialog">
        <h2 id="online-avatar-title">Wähle dein Profilbild</h2>
        <p class="setup-copy">Jedes Bild kann nur einmal pro Online-Gruppe verwendet werden.</p>
        <div class="avatar-choice-grid">${choices.map((avatar) => {
          const unavailable = reserved.has(avatar.id)
          const selected = avatar.id === selectedId && !unavailable
          return `<button type="button" class="avatar-choice${selected ? ' is-selected' : ''}${unavailable ? ' is-unavailable' : ''}" data-online-avatar-id="${avatar.id}" aria-label="${escapeHtml(avatar.label)}${unavailable ? ' – bereits vergeben' : ''}" aria-pressed="${selected}" ${unavailable ? 'disabled' : ''}><span class="avatar-choice-visual" style="--avatar-ring:${avatar.color}">${avatarVisualMarkup(avatar.id, '', true)}</span>${appTheme === 'aurora' || unavailable ? `<span class="aurora-skin-label">${unavailable ? 'Vergeben' : escapeHtml(avatar.label)}</span>` : ''}</button>`
        }).join('')}</div>
        ${choices.every((avatar) => reserved.has(avatar.id)) ? '<p class="setup-copy">Alle Profilbilder sind bereits vergeben.</p>' : ''}
        ${onlineNotice ? `<p class="setup-copy" role="status">${escapeHtml(onlineNotice)}</p>` : ''}
        <button type="button" class="game-button" data-modal-close>Schließen</button>
      </div>
    </div>`
  }
  if (activeOnlineModal === 'invite') {
    return `<div class="setup-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="online-invite-title">
      <div class="setup-modal">
        <h2 id="online-invite-title">Einladen</h2>
        <p class="setup-copy">Teile diesen Gruppencode mit deinen Mitspielern.</p>
        <output class="invite-code">${escapeHtml(onlineGroup.inviteCode)}</output>
        <button class="game-button primary" type="button" data-modal-close>Fertig</button>
      </div>
    </div>`
  }
  const isCreate = activeOnlineModal === 'create'
  return `<div class="setup-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="online-modal-title">
    <form class="setup-modal" data-online-modal-form>
      <h2 id="online-modal-title">${isCreate ? 'Gruppe erstellen' : 'Gruppe beitreten'}</h2>
      ${isCreate ? '<p class="setup-copy">Erstelle eine private Gruppe und lade deine Mitspieler per Link ein.</p>' : '<label class="profile-name-label" for="online-group-input">Gruppencode</label><input class="profile-name-input" id="online-group-input" name="online-group-input" maxlength="40" autocomplete="off" required>'}
      <div class="modal-actions">
        <button class="game-button" type="button" data-modal-close>Abbrechen</button>
        <button class="game-button primary" type="submit">${isCreate ? 'Erstellen' : 'Beitreten'}</button>
      </div>
    </form>
  </div>`
}

function bindSetupModeSwitch() {
  app.querySelectorAll<HTMLButtonElement>('[data-setup-mode]').forEach((button) => button.addEventListener('click', async () => {
    playSound('ui-click')
    if (button.dataset.setupMode === 'offline' && !await leaveCurrentOnlineGroup()) return
    setupMode = button.dataset.setupMode === 'online' ? 'online' : 'offline'
    if (setupMode === 'offline') {
      pendingInviteCode = null
      pendingSlotInvitation = null
      onlineIdentityDraft = null
      rememberOnlineRoom(null)
      if (window.location.hash.includes('?invite=')) history.replaceState(null, '', `#${activeGame}-menu`)
    }
    activeOnlineModal = null
    renderModeMenu()
  }))
}

function bindOfflineSetup() {
  bindPlayerReordering(app, (ids) => { players = ids.map((id) => players.find((player) => player.id === id)!) })
  app.querySelectorAll<HTMLButtonElement>('[data-edit-player-entry]').forEach((button) => button.addEventListener('click', () => {
    const playerId = button.dataset.editPlayerEntry
    if (!playerId) return
    editingPlayerId = playerId
    renderModeMenu()
    activatePlayerInput(playerId, { selectAll: true, source: 'tap' })
  }))
  app.querySelectorAll<HTMLInputElement>('[data-player-entry]').forEach((input) => {
    input.addEventListener('focus', () => handlePlayerInputFocus(input))
    input.addEventListener('blur', () => { if (input.dataset.playerEntry) finishPlayerNameEditing(input.dataset.playerEntry) })
    input.addEventListener('click', (event) => event.stopPropagation())
    input.addEventListener('input', () => {
      clearPlayerNameSelection(input)
      players = players.map((player) => player.id === input.dataset.playerEntry ? { ...player, name: input.value } : player)
    })
  })
  app.querySelectorAll<HTMLElement>('[data-player-row]').forEach((row) => {
    row.addEventListener('pointerdown', handlePlayerPointerDown)
    row.addEventListener('pointermove', handlePlayerPointerMove)
    row.addEventListener('pointerup', handlePlayerPointerUp)
    row.addEventListener('pointercancel', clearPlayerTapTracking)
  })
  updatePlayerInputTabState(activePlayerInputId)
  app.querySelectorAll<HTMLButtonElement>('[data-remove-player]').forEach((button) => button.addEventListener('click', () => {
    if (players.length === 1) return
    playActionSound('remove-player')
    const playerId = button.dataset.removePlayer
    if (!playerId) return
    const row = button.closest<HTMLElement>('[data-player-row]')
    const input = row?.querySelector<HTMLInputElement>('[data-player-entry]')
    const removingActivePlayer = activePlayerInputId === playerId || document.activeElement === input
    if (editingPlayerId === playerId) editingPlayerId = null
    playerNameBeforeEditing.delete(playerId)
    players = players.filter((player) => player.id !== playerId)
    if (removingActivePlayer) {
      input?.blur()
      finishNormalPlayerLayoutImmediately()
    }
    row?.remove()
    if (appTheme === 'aurora') {
      const count = app.querySelector<HTMLElement>('[data-aurora-roster-count]')
      if (count) count.textContent = String(players.length)
    }
    updatePersistentBottomSpacer()
    app.querySelectorAll<HTMLButtonElement>('[data-remove-player]').forEach((removeButton) => {
      removeButton.disabled = players.length === 1
    })
  }))
  app.querySelectorAll<HTMLButtonElement>('[data-edit-player-avatar]').forEach((button) => button.addEventListener('click', () => {
    playSound('ui-click')
    editingPlayerId = null
    avatarEditorPlayerId = button.dataset.editPlayerAvatar ?? null
    renderModeMenu()
  }))
  app.querySelector<HTMLButtonElement>('[data-close-player-avatar]')?.addEventListener('click', () => {
    playSound('ui-back')
    avatarEditorPlayerId = null
    renderModeMenu()
  })
  app.querySelectorAll<HTMLButtonElement>('[data-player-avatar-id]').forEach((button) => button.addEventListener('click', () => {
    const avatarId = button.dataset.playerAvatarId
    if (!avatarId || !avatarEditorPlayerId || button.disabled) return
    playActionSound('select')
    players = players.map((player) => player.id === avatarEditorPlayerId
      ? { ...player, avatarId, avatar: avatarSource(avatarId), avatarColor: avatarColor(avatarId) }
      : player)
    avatarEditorPlayerId = null
    renderModeMenu()
  }))
  app.querySelector<HTMLButtonElement>('[data-add-player]')!.addEventListener('click', () => {
    playActionSound('add-player')
    const player = createLocalPlayer(players.length + 1)
    players.push(player)
    editingPlayerId = player.id
    landscapeAddedPlayerId = appTheme === 'aurora' && window.matchMedia('(orientation: landscape)').matches ? player.id : null
    renderModeMenu()
    if (landscapeAddedPlayerId && hasRoomForLandscapeLobbyActions()) revealLandscapeLobbyActions()
    activatePlayerInput(player.id, { selectAll: true, source: 'add' })
    if (landscapeAddedPlayerId === player.id) requestAnimationFrame(() => {
      if (landscapeAddedPlayerId === player.id && hasRoomForLandscapeLobbyActions()) revealLandscapeLobbyActions()
    })
  })
  app.querySelector<HTMLButtonElement>('[data-resume-game]')?.addEventListener('click', resumeLastOfflineGame)
  app.querySelector<HTMLButtonElement>('[data-start-game]')!.addEventListener('click', () => {
    startSetupGame(players, true)
  })
}

// Keep the newly appended player and the actions immediately below in view.
// The existing keyboard positioning still takes precedence while typing.
function revealPlayerActions(scroller: HTMLElement, action: Element | null) {
  if (!action) return
  const viewport = window.visualViewport
  const visibleBottom = Math.min(scroller.getBoundingClientRect().bottom, (viewport?.offsetTop ?? 0) + (viewport?.height ?? window.innerHeight))
  const shell = scroller.querySelector<HTMLElement>('.setup-shell') ?? scroller
  const bottomInset = Math.max(10, Number.parseFloat(getComputedStyle(shell).paddingBottom) || 0)
  const extraScroll = action.getBoundingClientRect().bottom - visibleBottom + bottomInset
  if (extraScroll > 0) scroller.scrollTop += extraScroll
}

function hasRoomForLandscapeLobbyActions() {
  const viewport = window.visualViewport
  // On rotation the stored keyboard baseline can briefly describe the old
  // portrait height. A full, sufficiently tall visual viewport can safely
  // show the final row and both actions even during that transition.
  return getKeyboardHeight() <= 40 || Boolean(viewport && viewport.height >= 220 && viewport.height + viewport.offsetTop >= window.innerHeight - 2)
}

function revealLandscapeLobbyActions() {
  if (appTheme !== 'aurora' || !window.matchMedia('(orientation: landscape)').matches) return
  const page = app.querySelector<HTMLElement>('.aurora-player-lobby')
  if (page) revealPlayerActions(page, page.querySelector('[data-start-game]'))
}

function activatePlayerInput(
  playerId: string,
  options: { selectAll: boolean; source: PlayerActivationSource },
) {
  const input = app.querySelector<HTMLInputElement>(`[data-player-entry="${CSS.escape(playerId)}"]`)
  if (!input) return
  updatePlayerInputTabState(playerId)
  const isAlreadyActive = activePlayerInputId === playerId && document.activeElement === input
  pendingSelectAllPlayerId = options.selectAll && !isAlreadyActive ? playerId : null
  if (isAlreadyActive) {
    clearPlayerNameSelection(input)
    return
  }
  input.focus({ preventScroll: true })
  if (document.activeElement === input && activePlayerInputId !== playerId) handlePlayerInputFocus(input)
}

function handlePlayerInputPointerDown(event: PointerEvent, input: HTMLInputElement) {
  event.stopPropagation()
  pointerPlayerInputId = input.dataset.playerEntry ?? null
  pendingSelectAllPlayerId = null
  clearPlayerNameSelection(input)
}

function handlePlayerPointerDown(event: PointerEvent) {
  if (playerPinchController.active || performance.now() < suppressPlayerTapUntil) return
  const row = event.currentTarget as HTMLElement
  if ((event.target as Element).closest('button')) return
  const playerId = row.dataset.playerRow
  const activeInput = row.querySelector<HTMLInputElement>('[data-player-entry].is-active-player-input')
  if (!playerId || activeInput && event.target === activeInput) {
    if (activeInput) handlePlayerInputPointerDown(event, activeInput)
    return
  }
  playerTapPointerId = event.pointerId
  playerTapPlayerId = playerId
  playerTapStartX = event.clientX
  playerTapStartY = event.clientY
  playerTapStartedAt = performance.now()
  playerTapMoved = false
  playerTapStartScrollTop = row.closest<HTMLElement>('.player-selection-page')?.scrollTop ?? 0
}

function handlePlayerPointerMove(event: PointerEvent) {
  if (event.pointerId !== playerTapPointerId) return
  const page = app.querySelector<HTMLElement>('.player-selection-page')
  const threshold = page?.classList.contains('is-selection-scrollable')
    ? PLAYER_TAP_MOVE_THRESHOLD
    : NON_SCROLLABLE_PLAYER_TAP_THRESHOLD
  if (Math.hypot(event.clientX - playerTapStartX, event.clientY - playerTapStartY) > threshold
    || Math.abs((page?.scrollTop ?? 0) - playerTapStartScrollTop) > PLAYER_TAP_SCROLL_THRESHOLD) {
    playerTapMoved = true
  }
}

function handlePlayerPointerUp(event: PointerEvent) {
  if (playerPinchController.active || performance.now() < suppressPlayerTapUntil) {
    clearPlayerTapTracking()
    return
  }
  if (event.pointerId !== playerTapPointerId) return
  const playerId = playerTapPlayerId
  const page = app.querySelector<HTMLElement>('.player-selection-page')
  const pageScrolled = Math.abs((page?.scrollTop ?? 0) - playerTapStartScrollTop) > PLAYER_TAP_SCROLL_THRESHOLD
  const isConfirmedTap = !playerTapMoved
    && !pageScrolled
    && performance.now() - playerTapStartedAt <= PLAYER_TAP_TIME_THRESHOLD
  clearPlayerTapTracking()
  if (!isConfirmedTap || !playerId) return
  activatePlayerInput(playerId, { selectAll: true, source: 'tap' })
}

function clearPlayerTapTracking() {
  playerTapPointerId = null
  playerTapPlayerId = null
  playerTapMoved = false
  playerTapStartScrollTop = 0
}

function handlePlayerInputFocus(input: HTMLInputElement) {
  const playerId = input.dataset.playerEntry
  if (!playerId) return
  if (activePlayerInputId && activePlayerInputId !== playerId) {
    finishPlayerNameEditing(activePlayerInputId)
  }
  if (!playerNameBeforeEditing.has(playerId)) {
    playerNameBeforeEditing.set(playerId, input.value)
  }
  const changedPlayer = activePlayerInputId !== playerId
  const samePlayerTap = pointerPlayerInputId === playerId && !changedPlayer
  const selectAll = !samePlayerTap && (changedPlayer || pendingSelectAllPlayerId === playerId)
  pointerPlayerInputId = null
  activePlayerInputId = playerId
  updatePlayerInputTabState(playerId)
  pendingSelectAllPlayerId = null
  app.querySelectorAll<HTMLInputElement>('[data-player-entry]').forEach((entry) => {
    if (entry !== input) clearPlayerNameSelection(entry)
  })
  if (selectAll) input.classList.add('is-new-player-name-selected')
  bindActivePlayerViewport()
  void beginPlayerFocusTransition(input, selectAll)
}

function updatePlayerInputTabState(activePlayerId: string | null) {
  app.querySelectorAll<HTMLInputElement>('[data-player-entry]').forEach((input) => {
    const isActive = input.dataset.playerEntry === activePlayerId
    input.tabIndex = isActive ? 0 : -1
    input.classList.toggle('is-active-player-input', isActive)
  })
}

function selectEntirePlayerName(input: HTMLInputElement) {
  input.classList.add('is-new-player-name-selected')
  input.select()
  input.setSelectionRange(0, input.value.length)
}

function clearPlayerNameSelection(input: HTMLInputElement) {
  input.classList.remove('is-new-player-name-selected')
}

function finishPlayerNameEditing(playerId: string) {
  const previousName = playerNameBeforeEditing.get(playerId)
  if (previousName === undefined) return
  const input = app.querySelector<HTMLInputElement>(`[data-player-entry="${CSS.escape(playerId)}"]`)
  if (input && input.value.trim().length === 0) {
    const index = players.findIndex((player) => player.id === playerId)
    if (index >= 0) {
      input.value = defaultPlayerName(index + 1)
      players = players.map((player) => player.id === playerId ? { ...player, name: input.value } : player)
    }
  }
  playerNameBeforeEditing.delete(playerId)
}

let playerSelectionScrollFrame = 0
let observedPlayerSelectionPage: HTMLElement | null = null
const playerSelectionResizeObserver = new ResizeObserver(() => schedulePlayerSelectionScrollState())

function bindPlayerSelectionScrollState(page: HTMLElement) {
  if (observedPlayerSelectionPage !== page) {
    playerSelectionResizeObserver.disconnect()
    observedPlayerSelectionPage = page
    playerSelectionResizeObserver.observe(page)
    const content = page.querySelector<HTMLElement>('.player-selection-zoom-layer')
    if (content) playerSelectionResizeObserver.observe(content)
  }
  schedulePlayerSelectionScrollState()
}

function schedulePlayerSelectionScrollState() {
  if (playerSelectionScrollFrame) return
  playerSelectionScrollFrame = requestAnimationFrame(updatePlayerSelectionScrollState)
}

function updatePlayerSelectionScrollState() {
  playerSelectionScrollFrame = 0
  const page = app.querySelector<HTMLElement>('.player-selection-page')
  if (!page) return
  const needsScroll = page.scrollHeight - page.clientHeight > PAGE_SCROLL_TOLERANCE
  page.classList.toggle('is-selection-scrollable', needsScroll)
  page.classList.toggle('is-selection-scroll-locked', !needsScroll)
  if (!needsScroll && temporaryKeyboardSpacer <= 0 && persistentBottomSpacer <= 0) page.scrollTop = 0
}

window.addEventListener('orientationchange', schedulePlayerSelectionScrollState)
window.addEventListener('resize', schedulePlayerSelectionScrollState)
window.visualViewport?.addEventListener('resize', schedulePlayerSelectionScrollState)

function applyPlayerSelectionSpacers(page = app.querySelector<HTMLElement>('.player-selection-page')) {
  if (!page) return
  page.style.setProperty('--temporary-keyboard-spacer', `${Math.max(0, temporaryKeyboardSpacer).toFixed(2)}px`)
  page.style.setProperty('--persistent-bottom-spacer', `${Math.max(0, persistentBottomSpacer).toFixed(2)}px`)
  schedulePlayerSelectionScrollState()
}

function requiredBottomSpacerForTarget(page: HTMLElement, row: HTMLElement, keyboardTop: number) {
  const currentSpacer = temporaryKeyboardSpacer + persistentBottomSpacer
  const baseScrollHeight = Math.max(0, page.scrollHeight - currentSpacer)
  const targetBottom = keyboardTop - ACTIVE_PLAYER_KEYBOARD_GAP
  const desiredScrollTop = page.scrollTop + row.getBoundingClientRect().bottom - targetBottom
  return Math.max(0, desiredScrollTop + page.clientHeight - baseScrollHeight)
}

function updatePersistentBottomSpacer(page = app.querySelector<HTMLElement>('.player-selection-page')) {
  if (!page || lastPlayerKeyboardTop <= 0) return
  const rows = app.querySelectorAll<HTMLElement>('[data-player-row]')
  const lastRow = rows.item(rows.length - 1)
  if (!lastRow) {
    persistentBottomSpacer = 0
    applyPlayerSelectionSpacers(page)
    return
  }
  const preservedScrollTop = page.scrollTop
  temporaryKeyboardSpacer = 0
  persistentBottomSpacer = 0
  applyPlayerSelectionSpacers(page)
  persistentBottomSpacer = requiredBottomSpacerForTarget(page, lastRow, lastPlayerKeyboardTop)
  applyPlayerSelectionSpacers(page)
  page.scrollTop = Math.min(preservedScrollTop, Math.max(0, page.scrollHeight - page.clientHeight))
}

function bindActivePlayerViewport() {
  if (pendingKeyboardPositionCleanup) return
  const viewport = window.visualViewport
  const cleanup = () => {
    if (activePlayerInputId) finishPlayerNameEditing(activePlayerInputId)
    viewport?.removeEventListener('resize', handleVisualViewportChange)
    viewport?.removeEventListener('scroll', handleVisualViewportChange)
    window.removeEventListener('resize', handleVisualViewportChange)
    if (playerPositionFrame) cancelAnimationFrame(playerPositionFrame)
    if (playerMotionFrame) cancelAnimationFrame(playerMotionFrame)
    if (keyboardTrackingFrame) cancelAnimationFrame(keyboardTrackingFrame)
    playerPositionFrame = 0
    playerMotionFrame = 0
    keyboardTrackingFrame = 0
    focusTransitionId += 1
    focusTransitionState = 'idle'
    pendingFocusPlayerId = null
    activePlayerInputId = null
    pendingSelectAllPlayerId = null
    pointerPlayerInputId = null
    clearPlayerTapTracking()
    const page = app.querySelector<HTMLElement>('.player-selection-page')
    page?.classList.remove('is-player-keyboard-open')
    if (pendingKeyboardPositionCleanup === cleanup) pendingKeyboardPositionCleanup = undefined
  }
  pendingKeyboardPositionCleanup = cleanup
  viewport?.addEventListener('resize', handleVisualViewportChange)
  viewport?.addEventListener('scroll', handleVisualViewportChange)
  window.addEventListener('resize', handleVisualViewportChange)
}

function handleVisualViewportChange() {
  const viewport = window.visualViewport
  const viewportHeight = viewport?.height ?? window.innerHeight
  const viewportOffsetTop = viewport?.offsetTop ?? 0
  const previousKeyboardTop = lastVisualViewportOffsetTop + lastVisualViewportHeight
  const viewportIsExpanding = viewportHeight > lastVisualViewportHeight + VIEWPORT_ANIMATION_EPSILON
  lastVisualViewportHeight = viewportHeight
  lastVisualViewportOffsetTop = viewportOffsetTop
  if (viewport) maximumVisualViewportHeight = Math.max(maximumVisualViewportHeight, viewport.height)
  const keyboardHeight = getKeyboardHeight()
  const page = app.querySelector<HTMLElement>('.player-selection-page')
  if (focusTransitionState === 'restoring-normal-layout') return
  if (focusTransitionState === 'waiting-for-native-focus') {
    return
  }
  if (viewportIsExpanding && keyboardHeight > 40) {
    startKeyboardSynchronizedClose(previousKeyboardTop)
    return
  }
  if (keyboardHeight <= 40) {
    app.querySelectorAll<HTMLInputElement>('[data-player-entry]').forEach(clearPlayerNameSelection)
    restoreNormalPlayerLayout()
    return
  }
  page?.classList.add('is-player-keyboard-open')
  if (focusTransitionState !== 'idle') {
    return
  }
  scheduleActivePlayerPositionUpdate()
}

function getKeyboardHeight() {
  const viewport = window.visualViewport
  // Rotating the phone changes the layout viewport width. The old portrait
  // height is not a keyboard baseline for the shorter landscape viewport.
  if (appTheme === 'aurora' && Math.abs(window.innerWidth - keyboardBaselineLayoutWidth) > 20) {
    keyboardBaselineLayoutWidth = window.innerWidth
    maximumVisualViewportHeight = (viewport?.height ?? window.innerHeight) + (viewport?.offsetTop ?? 0)
  }
  return viewport
    ? Math.max(0, maximumVisualViewportHeight - viewport.height - viewport.offsetTop)
    : 0
}

function trackKeyboardOpening(
  transitionId: number,
  row: HTMLElement,
  content: HTMLElement,
) {
  let previousHeight = lastVisualViewportHeight
  let previousOffsetTop = lastVisualViewportOffsetTop
  let movementStartedAt = 0
  let stableFrames = 0
  let observedFrames = 0
  let selectionReinforced = false

  return new Promise<boolean>((resolve) => {
    const updateFrame = (now: number) => {
      if (transitionId !== focusTransitionId || !row.isConnected || !content.isConnected) {
        keyboardTrackingFrame = 0
        resolve(false)
        return
      }
      const viewport = window.visualViewport
      const height = viewport?.height ?? window.innerHeight
      const offsetTop = viewport?.offsetTop ?? 0
      const viewportMoved = Math.abs(height - previousHeight) > VIEWPORT_ANIMATION_EPSILON
        || Math.abs(offsetTop - previousOffsetTop) > VIEWPORT_ANIMATION_EPSILON

      if (viewportMoved && !movementStartedAt) movementStartedAt = now
      if (viewportMoved && !selectionReinforced) {
        const input = row.querySelector<HTMLInputElement>('[data-player-entry]')
        if (input?.classList.contains('is-new-player-name-selected') && document.activeElement === input) {
          selectEntirePlayerName(input)
          selectionReinforced = true
        }
      }
      if (movementStartedAt || getKeyboardHeight() > 40) {
        applyPlayerPositionForKeyboardTop(row, content, offsetTop + height)
      }
      stableFrames = movementStartedAt && !viewportMoved ? stableFrames + 1 : 0
      previousHeight = height
      previousOffsetTop = offsetTop
      observedFrames += 1

      if (stableFrames >= REQUIRED_STABLE_VIEWPORT_FRAMES) {
        keyboardTrackingFrame = 0
        lastKeyboardAnimationDuration = adjustedKeyboardAnimationDuration(now - movementStartedAt)
        applyPlayerPositionForKeyboardTop(row, content, offsetTop + height, true)
        resolve(true)
        return
      }
      if (!movementStartedAt && observedFrames >= 30) {
        keyboardTrackingFrame = 0
        resolve(false)
        return
      }
      keyboardTrackingFrame = requestAnimationFrame(updateFrame)
    }
    keyboardTrackingFrame = requestAnimationFrame(updateFrame)
  })
}

function applyPlayerPositionForKeyboardTop(
  row: HTMLElement,
  _content: HTMLElement,
  keyboardTop: number,
  snapToTarget = false,
) {
  const page = row.closest<HTMLElement>('.player-selection-page')
  if (!page) return
  lastPlayerKeyboardTop = keyboardTop
  const neededTemporarySpacer = Math.max(
    0,
    requiredBottomSpacerForTarget(page, row, keyboardTop) - persistentBottomSpacer,
  )
  if (neededTemporarySpacer > temporaryKeyboardSpacer) {
    temporaryKeyboardSpacer = neededTemporarySpacer
    applyPlayerSelectionSpacers(page)
  }
  const targetBottom = keyboardTop - ACTIVE_PLAYER_KEYBOARD_GAP
  const targetScrollTop = Math.max(0, page.scrollTop + row.getBoundingClientRect().bottom - targetBottom)
  page.scrollTop = snapToTarget
    ? targetScrollTop
    : page.scrollTop + (targetScrollTop - page.scrollTop) * KEYBOARD_FRAME_FOLLOW_FACTOR
  if (snapToTarget) {
    const finalError = row.getBoundingClientRect().bottom - targetBottom
    if (Math.abs(finalError) > 1.5) page.scrollTop += finalError
  }
}

function adjustedKeyboardAnimationDuration(measuredDuration: number) {
  return Math.max(230, Math.min(measuredDuration * ANIMATION_SPEED_MULTIPLIER, 360))
}

async function beginPlayerFocusTransition(input: HTMLInputElement, selectAll: boolean) {
  const playerId = input.dataset.playerEntry
  const row = input.closest<HTMLElement>('[data-player-row]')
  if (!playerId || !row) return

  const transitionId = ++focusTransitionId
  cancelPlayerPositionWork()
  pendingFocusPlayerId = playerId
  focusTransitionState = 'waiting-for-native-focus'

  if (selectAll) {
    selectEntirePlayerName(input)
    requestAnimationFrame(() => {
      if (transitionId === focusTransitionId
        && document.activeElement === input
        && input.classList.contains('is-new-player-name-selected')) {
        selectEntirePlayerName(input)
      }
    })
  }
  const content = input.closest<HTMLElement>('.setup-shell')
  if (!content) return
  const keyboardAlreadyOpen = getKeyboardHeight() > 40
  if (keyboardAlreadyOpen) focusTransitionState = 'animating'
  const completed = keyboardAlreadyOpen
    ? await positionActivePlayer(transitionId)
    : await trackKeyboardOpening(transitionId, row, content)
  if (!completed || transitionId !== focusTransitionId) {
    if (transitionId === focusTransitionId) {
      pendingFocusPlayerId = null
      focusTransitionState = 'idle'
      if (landscapeAddedPlayerId === playerId && hasRoomForLandscapeLobbyActions()) {
        revealLandscapeLobbyActions()
        landscapeAddedPlayerId = null
      }
    }
    return
  }

  activePlayerInputId = playerId
  pendingFocusPlayerId = null
  focusTransitionState = 'idle'
  if (landscapeAddedPlayerId === playerId && hasRoomForLandscapeLobbyActions()) {
    revealLandscapeLobbyActions()
    landscapeAddedPlayerId = null
  }
}

function scheduleActivePlayerPositionUpdate() {
  if (focusTransitionState !== 'idle') {
    return
  }
  if (playerMotionFrame) return
  if (playerPositionFrame) cancelAnimationFrame(playerPositionFrame)
  playerPositionFrame = requestAnimationFrame(() => {
    playerPositionFrame = 0
    void positionActivePlayer(focusTransitionId)
  })
}

function cancelPlayerPositionWork() {
  if (playerMotionFrame) cancelAnimationFrame(playerMotionFrame)
  if (playerPositionFrame) cancelAnimationFrame(playerPositionFrame)
  if (keyboardTrackingFrame) cancelAnimationFrame(keyboardTrackingFrame)
  playerMotionFrame = 0
  playerPositionFrame = 0
  keyboardTrackingFrame = 0
}

function finishAfterKeyboardClosed(transitionId: number) {
  const waitForClosedFrame = () => {
    if (transitionId !== focusTransitionId) {
      keyboardTrackingFrame = 0
      return
    }
    if (getKeyboardHeight() <= 40) {
      keyboardTrackingFrame = 0
      finishNormalPlayerLayout(transitionId)
      return
    }
    keyboardTrackingFrame = requestAnimationFrame(waitForClosedFrame)
  }
  keyboardTrackingFrame = requestAnimationFrame(waitForClosedFrame)
}

function startKeyboardSynchronizedClose(startKeyboardTop: number) {
  if (focusTransitionState === 'restoring-normal-layout') return
  const page = app.querySelector<HTMLElement>('.player-selection-page')
  if (!page) {
    restoreNormalPlayerLayout()
    return
  }

  const transitionId = ++focusTransitionId
  cancelPlayerPositionWork()
  focusTransitionState = 'restoring-normal-layout'
  const closingPlayerId = activePlayerInputId
  const activeIndex = players.findIndex((player) => player.id === closingPlayerId)
  if (activePlayerInputId) finishPlayerNameEditing(activePlayerInputId)
  pendingFocusPlayerId = null
  activePlayerInputId = null
  pendingSelectAllPlayerId = null
  pointerPlayerInputId = null
  lastPlayerKeyboardTop = Math.max(lastPlayerKeyboardTop, startKeyboardTop)
  if (activeIndex === 0) {
    void animatePlayerPageScroll(page, 0, transitionId).then((completed) => {
      if (!completed) return
      temporaryKeyboardSpacer = 0
      persistentBottomSpacer = 0
      applyPlayerSelectionSpacers(page)
      finishAfterKeyboardClosed(transitionId)
    })
    return
  }
  preservePlayerSelectionAfterKeyboard(page, closingPlayerId)
  finishAfterKeyboardClosed(transitionId)
}

function restoreNormalPlayerLayout() {
  if (focusTransitionState === 'restoring-normal-layout') return
  const page = app.querySelector<HTMLElement>('.player-selection-page')
  const closingPlayerId = activePlayerInputId
  const activeIndex = players.findIndex((player) => player.id === closingPlayerId)
  const transitionId = ++focusTransitionId
  cancelPlayerPositionWork()
  focusTransitionState = 'restoring-normal-layout'
  if (activePlayerInputId) finishPlayerNameEditing(activePlayerInputId)
  pendingFocusPlayerId = null
  activePlayerInputId = null
  pendingSelectAllPlayerId = null
  pointerPlayerInputId = null
  if (!page) {
    finishNormalPlayerLayout(transitionId)
    return
  }
  if (activeIndex === 0) {
    void animatePlayerPageScroll(page, 0, transitionId).then((completed) => {
      if (!completed) return
      temporaryKeyboardSpacer = 0
      persistentBottomSpacer = 0
      applyPlayerSelectionSpacers(page)
      finishNormalPlayerLayout(transitionId)
    })
    return
  }
  preservePlayerSelectionAfterKeyboard(page, closingPlayerId)
  finishNormalPlayerLayout(transitionId)
}

function preservePlayerSelectionAfterKeyboard(page: HTMLElement, playerId: string | null) {
  const row = playerId
    ? app.querySelector<HTMLElement>(`[data-player-row="${CSS.escape(playerId)}"]`)
    : null
  const preservedScrollTop = page.scrollTop
  const preservedPlayerTop = row?.getBoundingClientRect().top
  updatePersistentBottomSpacer(page)
  if (temporaryKeyboardSpacer > 0) {
    persistentBottomSpacer = Math.max(persistentBottomSpacer, temporaryKeyboardSpacer)
    temporaryKeyboardSpacer = 0
    applyPlayerSelectionSpacers(page)
  }
  page.scrollTop = preservedScrollTop
  if (row && preservedPlayerTop !== undefined) {
    page.scrollTop += row.getBoundingClientRect().top - preservedPlayerTop
  }
}

function finishNormalPlayerLayout(transitionId: number) {
  if (transitionId !== focusTransitionId) return
  updatePlayerInputTabState(null)
  app.querySelector('.player-selection-page')?.classList.remove('is-player-keyboard-open')
  focusTransitionState = 'idle'
  if (landscapeAddedPlayerId && players.at(-1)?.id === landscapeAddedPlayerId) revealLandscapeLobbyActions()
  landscapeAddedPlayerId = null
}

function finishNormalPlayerLayoutImmediately() {
  focusTransitionId += 1
  cancelPlayerPositionWork()
  updatePlayerInputTabState(null)
  activePlayerInputId = null
  pendingFocusPlayerId = null
  pendingSelectAllPlayerId = null
  pointerPlayerInputId = null
  focusTransitionState = 'idle'
  app.querySelector('.player-selection-page')?.classList.remove('is-player-keyboard-open')
}

async function positionActivePlayer(transitionId: number) {
  const playerId = pendingFocusPlayerId ?? activePlayerInputId
  if (!playerId) return false
  const input = app.querySelector<HTMLInputElement>(`[data-player-entry="${CSS.escape(playerId)}"]`)
  const row = input?.closest<HTMLElement>('[data-player-row]')
  const content = input?.closest<HTMLElement>('.setup-shell')
  const page = input?.closest<HTMLElement>('.player-selection-page')
  const viewport = window.visualViewport
  if (!input || !row || !content || !page || document.activeElement !== input) return false
  const keyboardHeight = getKeyboardHeight()
  if (keyboardHeight <= 40) return false
  const keyboardTop = (viewport?.offsetTop ?? 0) + (viewport?.height ?? window.innerHeight)
  lastPlayerKeyboardTop = keyboardTop
  const neededTemporarySpacer = Math.max(
    0,
    requiredBottomSpacerForTarget(page, row, keyboardTop) - persistentBottomSpacer,
  )
  if (neededTemporarySpacer > temporaryKeyboardSpacer) {
    temporaryKeyboardSpacer = neededTemporarySpacer
    applyPlayerSelectionSpacers(page)
  }
  const targetBottom = keyboardTop - ACTIVE_PLAYER_KEYBOARD_GAP
  const targetScrollTop = Math.max(0, page.scrollTop + row.getBoundingClientRect().bottom - targetBottom)
  if (Math.abs(targetScrollTop - page.scrollTop) <= 2) {
    page.scrollTop = targetScrollTop
    return true
  }
  return animatePlayerPageScroll(page, targetScrollTop, transitionId)
}

function animatePlayerPageScroll(page: HTMLElement, targetScrollTop: number, transitionId: number) {
  if (playerMotionFrame) cancelAnimationFrame(playerMotionFrame)
  playerMotionFrame = 0
  const startScrollTop = page.scrollTop
  const scrollDistance = targetScrollTop - startScrollTop
  if (Math.abs(scrollDistance) < .5) {
    page.scrollTop = targetScrollTop
    return Promise.resolve(true)
  }
  const startedAt = performance.now()
  const duration = lastKeyboardAnimationDuration
  return new Promise<boolean>((resolve) => {
    const animate = (now: number) => {
      if (transitionId !== focusTransitionId || !page.isConnected) {
        playerMotionFrame = 0
        resolve(false)
        return
      }
      const progress = Math.min(1, (now - startedAt) / duration)
      const easedProgress = 1 - Math.pow(1 - progress, 3)
      page.scrollTop = startScrollTop + scrollDistance * easedProgress
      if (progress < 1) {
        playerMotionFrame = requestAnimationFrame(animate)
        return
      }
      playerMotionFrame = 0
      page.scrollTop = targetScrollTop
      resolve(true)
    }
    playerMotionFrame = requestAnimationFrame(animate)
  })
}

function validateOnlineIdentity() {
  const input = app.querySelector<HTMLInputElement>('#online-player-name')
  if (!input) return false
  if (!input.value.trim()) {
    input.setCustomValidity('Bitte gib einen Spielernamen ein.')
    input.reportValidity()
    input.focus()
    return false
  }
  input.setCustomValidity('')
  onlineIdentityDraft = { ...currentOnlineProfile(), name: input.value.trim() }
  const id = onlineIdentityDraft.avatarId
  if (!id || reservedOnlineAvatarIds().has(id)) {
    onlineIdentityDraft = { ...onlineIdentityDraft, avatarId: null }
    onlineNotice = 'Bitte wähle ein freies Profilbild aus.'
    openOnlineAvatarPicker()
    return false
  }
  return true
}

function bindOnlineSetup() {
  app.querySelector<HTMLInputElement>('#online-player-name')?.addEventListener('input', (event) => {
    const input = event.currentTarget as HTMLInputElement
    input.setCustomValidity('')
    onlineIdentityDraft = { ...currentOnlineProfile(), name: input.value }
  })
  app.querySelectorAll<HTMLButtonElement>('[data-online-avatar-edit]').forEach((button) => button.addEventListener('click', openOnlineAvatarPicker))
  app.querySelector<HTMLButtonElement>('[data-online-create]')?.addEventListener('click', () => {
    if (!validateOnlineIdentity()) return
    activeOnlineModal = 'create'
    renderModeMenu()
  })
  app.querySelector<HTMLButtonElement>('[data-online-join]')?.addEventListener('click', () => {
    activeOnlineModal = 'join'
    renderModeMenu()
  })
  app.querySelector<HTMLButtonElement>('[data-online-accept-invite]')?.addEventListener('click', () => {
    if (pendingInviteCode) {
      const knownLobby = pendingSlotInvitation?.code === pendingInviteCode && pendingSlotInvitation.details.status === 'lobby'
      if (!knownLobby || validateOnlineIdentity()) void submitOnlineGroupAction('join', pendingInviteCode)
    }
  })
  app.querySelector<HTMLButtonElement>('[data-online-dismiss-invite]')?.addEventListener('click', () => {
    if (onlineJoining) return
    pendingInviteCode = null
    pendingSlotInvitation = null
    onlineIdentityDraft = null
    history.replaceState(null, '', `#${activeGame}-online`)
    renderModeMenu()
  })
  app.querySelector<HTMLButtonElement>('[data-online-leave]')?.addEventListener('click', async () => {
    if (!await leaveCurrentOnlineGroup()) { renderModeMenu(); return }
    onlineNotice = 'Gruppe verlassen.'
    history.replaceState(null, '', `#${activeGame}-online`)
    renderModeMenu()
  })
  app.querySelector<HTMLButtonElement>('[data-online-invite]')?.addEventListener('click', () => {
    activeOnlineModal = 'invite'
    renderModeMenu()
  })
  app.querySelector<HTMLButtonElement>('[data-copy-invite]')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl(onlineGroup.inviteCode, activeGame))
      onlineNotice = 'Einladungslink kopiert.'
    } catch {
      onlineNotice = 'Link markieren und manuell kopieren.'
    }
    renderModeMenu()
  })
  app.querySelectorAll<HTMLButtonElement>('[data-remove-player]').forEach((button) => button.addEventListener('click', () => {
    if (!onlineGroup.isHost || onlineGroup.players.length === 1 || !onlineGroup.groupId || !button.dataset.removePlayer) return
    button.disabled = true
    void removeOnlineMember(onlineGroup.groupId, button.dataset.removePlayer).then(refreshOnlineGroup).catch(error => {
      console.warn('[Online] Spieler konnte nicht entfernt werden.', error)
      onlineNotice = 'Spieler konnte nicht entfernt werden. Versuche es erneut.'
      renderModeMenu()
    })
  }))
  app.querySelector<HTMLButtonElement>('[data-start-game]')?.addEventListener('click', async (event) => {
    if (!onlineGroup.joined || onlineGroup.players.length < 2 || !onlineGroup.isHost || !onlineGroup.groupId || onlineStarting || isPageTransitionRunning) return
    const groupId = onlineGroup.groupId
    const game = activeGame
    onlineStarting = true
    ;(event.currentTarget as HTMLButtonElement).disabled = true
    try {
      await startSetupGame(onlineGroup.players, false)
      if (onlineGroup.groupId !== groupId || window.location.hash.split('?')[0] !== `#${game}`) return
      const state = structuredClone(game === 'klatschen' ? getKlatschenState() : getBusfahrerState())
      await updateOnlineGameState(groupId, state, 'playing')
      onlineGroup.gameState = state
      onlineGroup.status = 'playing'
      const fresh = await fetchGroupSnapshot(groupId)
      onlineStarting = false
      applyOnlineSnapshot(fresh.group, fresh.members, false)
      // Starting keeps both boards locked until the authoritative snapshot.
      if (game === 'klatschen' && fresh.group.game_state) applyKlatschenState(fresh.group.game_state as KlatschenGameState)
      else if (game === 'busfahrer' && fresh.group.game_state) applyBusfahrerState(fresh.group.game_state as BusfahrerGameState)
    } catch (error) {
      onlineNotice = error instanceof Error ? error.message : 'Online-Spiel konnte nicht gestartet werden.'
      window.location.hash = `#${game}-online`
    } finally { onlineStarting = false }
  })
}

function bindOnlineModal() {
  scheduleAvatarAvailabilityRefresh()
  app.querySelectorAll<HTMLButtonElement>('[data-claim-online-slot]').forEach((button) => button.addEventListener('click', () => {
    const pending = pendingSlotInvitation
    if (pending && button.dataset.claimOnlineSlot) void submitOnlineGroupAction('join', pending.code, button.dataset.claimOnlineSlot)
  }))
  app.querySelector<HTMLButtonElement>('[data-refresh-online-slots]')?.addEventListener('click', () => {
    if (pendingSlotInvitation) void submitOnlineGroupAction('join', pendingSlotInvitation.code)
  })
  app.querySelectorAll<HTMLButtonElement>('[data-online-avatar-id]').forEach((button) => button.addEventListener('click', () => {
    if (!button.dataset.onlineAvatarId || reservedOnlineAvatarIds().has(button.dataset.onlineAvatarId)) return
    onlineNotice = ''
    onlineIdentityDraft = { ...currentOnlineProfile(), avatarId: button.dataset.onlineAvatarId }
    playSound('ui-confirm')
    activeOnlineModal = null
    renderModeMenu()
  }))
  app.querySelectorAll<HTMLButtonElement>('[data-modal-close]').forEach((button) => button.addEventListener('click', () => {
    if (activeOnlineModal === 'claim-slot') pendingSlotInvitation = null
    activeOnlineModal = null
    renderModeMenu()
  }))
  app.querySelector<HTMLFormElement>('[data-online-modal-form]')?.addEventListener('submit', (event) => {
    event.preventDefault()
    const form = event.currentTarget as HTMLFormElement
    const input = form.querySelector<HTMLInputElement>('#online-group-input')
    if (input && !input.value.trim()) {
      input.reportValidity()
      return
    }
    if (activeOnlineModal === 'create' || activeOnlineModal === 'join') {
      void submitOnlineGroupAction(activeOnlineModal, input?.value.trim() ?? '')
    }
  })
  const modalInput = app.querySelector<HTMLInputElement>('#online-group-input')
  if (modalInput) window.setTimeout(() => {
    modalInput.focus()
    modalInput.select()
  }, 0)
}

async function submitOnlineGroupAction(mode: 'create' | 'join', inviteCode = '', slotId?: string) {
  if (!authStateLoaded || onlineJoining || !onlineAvailable()) return
  const game = activeGame
  const identity = { ...currentOnlineProfile(), name: currentOnlineProfile().name.trim() }
  if (mode === 'create' && (!identity.name || !identity.avatarId)) return
  const code = inviteCode.trim().toUpperCase()
  if (mode === 'join' && !code) return
  onlineJoining = true
  const selectingSlot = Boolean(slotId)
  if (!selectingSlot) activeOnlineModal = null
  onlineNotice = 'Verbindung wird aufgebaut …'
  renderModeMenu()
  const stillOnLobby = () => setupMode === 'online' && activeGame === game
    && /^#(?:klatschen|busfahrer)-(?:online|menu)$/.test(window.location.hash.split('?')[0] ?? '')
  try {
    const user = await ensureGuestSession()
    if (!stillOnLobby()) return
    let group: OnlineGroup
    if (mode === 'join') {
      const details = await fetchOnlineInvitation(code)
      if (!stillOnLobby()) return
      if (details.own_slot_id && details.group_id) {
        // Reconnecting devices keep their existing slot and name, including a
        // recipient who refreshed during an offline transfer.
        const existing = await fetchGroupSnapshot(details.group_id)
        if (!stillOnLobby()) return
        if (existing.group.status !== 'finished') {
          group = existing.group
        } else {
          setupMode = 'online'
          activeGame = 'klatschen'
          applyOnlineSnapshot(existing.group, existing.members, false)
          subscribeCurrentGroup()
          pendingSlotInvitation = null
          activeOnlineModal = null
          if (await handleOfflineTransfer(existing.group)) return
          clearCurrentOnlineGroup()
          throw new Error('Das Spiel ist beendet.')
        }
      } else if (details.status === 'playing' && details.is_hybrid) {
        // Slot selection is authoritative: do not create an extra player.
        pendingSlotInvitation = { code, details }
        if (!slotId) {
          onlineNotice = ''
          activeOnlineModal = 'claim-slot'
          return
        }
        if (!details.slots.some((slot) => slot.id === slotId)) {
          onlineNotice = 'Dieser Spieler ist inzwischen verbunden oder hat gerade eine offene Karte. Bitte wähle erneut.'
          activeOnlineModal = 'claim-slot'
          return
        }
        try { group = await claimOnlineSlot(code, slotId) }
        catch (error) {
          // A second device might claim the same slot while the dialog is
          // open. Refresh the authoritative list rather than silently taking
          // an alternate identity or starting a new game.
          const fresh = await fetchOnlineInvitation(code)
          if (fresh.own_slot_id && fresh.group_id) group = (await fetchGroupSnapshot(fresh.group_id)).group
          else {
            pendingSlotInvitation = { code, details: fresh }
            activeOnlineModal = 'claim-slot'
            onlineNotice = error instanceof Error ? error.message : 'Spieler nicht mehr verfügbar.'
            return
          }
        }
      } else if (details.status === 'lobby') {
        const hasSeenIdentity = pendingSlotInvitation?.code === code && pendingSlotInvitation.details.status === 'lobby'
        pendingSlotInvitation = { code, details }
        pendingInviteCode = code
        history.replaceState(null, '', `#${game}-online?invite=${encodeURIComponent(code)}`)
        if (!hasSeenIdentity || !identity.avatarId || reservedOnlineAvatarIds().has(identity.avatarId)) {
          onlineIdentityDraft = { name: identity.name, avatarId: null }
          onlineNotice = hasSeenIdentity && identity.avatarId ? 'Dieses Profilbild ist inzwischen vergeben. Wähle ein anderes.' : 'Wähle ein freies Profilbild und deinen Spielernamen.'
          activeOnlineModal = 'guest-avatar'
          return
        }
        if (!identity.name) {
          onlineNotice = 'Bitte gib deinen Spielernamen ein.'
          return
        }
        try {
          group = await joinOnlineGroup(code, user, identity.name, identity.avatarId)
        } catch (error) {
          const fresh = await fetchOnlineInvitation(code)
          if (fresh.own_slot_id && fresh.group_id) group = (await fetchGroupSnapshot(fresh.group_id)).group
          else if (fresh.status === 'lobby' && (fresh.taken_avatar_ids ?? []).includes(identity.avatarId)) {
            pendingSlotInvitation = { code, details: fresh }
            onlineIdentityDraft = { name: identity.name, avatarId: null }
            onlineNotice = 'Dieses Profilbild wurde gerade vergeben. Wähle ein anderes.'
            activeOnlineModal = 'guest-avatar'
            return
          } else throw error
        }
      } else {
        throw new Error('Die Partie läuft bereits und hat keine freien Spieler.')
      }
    } else {
      if (!identity.avatarId) throw new Error('Bitte wähle ein Profilbild aus.')
      group = await createOnlineGroup(user, identity.name, identity.avatarId, game === 'klatschen' ? 'klatschen' : 'blobfahrer')
    }
    if (!stillOnLobby()) {
      // Do not remove an existing member just because they closed a reconnect
      // view while the snapshot was loading.
      if (mode === 'create') await leaveOnlineGroup(group.id, user.id)
      return
    }
    const snapshot = await fetchGroupSnapshot(group.id)
    if (!stillOnLobby()) {
      if (mode === 'create') await leaveOnlineGroup(group.id, user.id)
      return
    }
    pendingInviteCode = null
    pendingSlotInvitation = null
    onlineIdentityDraft = null
    activeOnlineModal = null
    const joinedGame = snapshot.group.game_key === 'klatschen' ? 'klatschen' : 'busfahrer'
    history.replaceState(null, '', `#${joinedGame}-online?invite=${encodeURIComponent(snapshot.group.invite_code)}`)
    applyOnlineSnapshot(snapshot.group, snapshot.members)
    subscribeCurrentGroup()
    onlineNotice = mode === 'create' ? 'Gruppe erstellt.' : 'Gruppe beigetreten.'
  } catch (error) {
    onlineNotice = error instanceof Error ? error.message : 'Online-Aktion fehlgeschlagen.'
    // Keep an incoming invitation intact so the user can retry, without
    // automatic sign-in or an automatic join loop.
  } finally {
    onlineJoining = false
    const route = window.location.hash.split('?')[0] ?? ''
    if (setupMode === 'online' && /^#(?:klatschen|busfahrer)-(?:online|menu)$/.test(route)) renderModeMenu()
  }
}

function startSetupGame(playerList: SetupPlayer[], rememberProfiles: boolean) {
  playSound('game-start')
  gamePlayerSnapshot = playerList.map((player, index) => ({ ...player, name: player.name.trim() || defaultPlayerName(index + 1) }))
  if (rememberProfiles) {
    profileStore.lastUsedProfileIds = players
      .map((player) => player.profileId)
      .filter((id) => profileStore.profiles.some((profile) => profile.id === id))
    saveProfileStore()
  }
  return navigateWithHorizontalSlide(activeGame, 'forward')
}


function renderOnlineMenu() {
  setupMode = 'online'
  renderModeMenu()
  return
  setupShell('<div class="setup-panel"><p class="eyebrow">Online</p><h2>Online-Spiel</h2><p class="setup-copy">Der Online-Modus wird als Nächstes eingerichtet.</p></div>', 'busfahrer-menu')
}

function renderOfflineMenu() {
  setupMode = 'offline'
  renderModeMenu()
}

function renderProfilePicker() {
  const selectedIds = new Set(players.map((player) => player.profileId))
  const availableProfiles = profileStore.profiles.filter((profile) => !selectedIds.has(profile.id))
  setupShell(`<div class="setup-panel profile-picker-panel"><p class="eyebrow">Spieler hinzufügen</p><h2>Profil auswählen</h2>
    <div class="saved-profile-grid">${availableProfiles.length ? availableProfiles.map((profile) => `<button class="saved-profile-card" type="button" data-select-profile="${escapeHtml(profile.id)}">
      ${playerAvatarMarkup({ avatarId: profile.avatarId, avatarColor: avatarColor(profile.avatarId), name: profile.name }, 'profile-card-avatar')}
      <strong>${escapeHtml(profile.name || 'Profil ohne Namen')}</strong><span>Auswählen</span>
    </button>`).join('') : '<p class="profile-empty-copy">Alle gespeicherten Profile sind bereits im Spiel.</p>'}</div>
    <button class="game-button primary profile-create-button" type="button" data-create-profile>Neues Profil anlegen</button>
  </div>`, gameRoute('-offline'))

  app.querySelectorAll<HTMLButtonElement>('[data-select-profile]').forEach((button) => button.addEventListener('click', () => {
    const profile = profileStore.profiles.find((item) => item.id === button.dataset.selectProfile)
    if (profile) players.push(setupPlayerFromProfile(profile))
    window.location.hash = gameRoute('-offline')
  }))
  app.querySelector<HTMLButtonElement>('[data-create-profile]')!.addEventListener('click', () => {
    profileEditorContext = { mode: 'new-player' }
    window.location.hash = gameRoute('-profile-editor')
  })
}


function bindProfileNameKeyboardPosition(input: HTMLInputElement) {
  const stage = appTheme === 'green' && window.matchMedia('(orientation: landscape)').matches
    ? input.closest<HTMLElement>('.primary-profile-page') ?? input.closest<HTMLElement>('.setup-stage')
    : input.closest<HTMLElement>('.setup-stage')
  const viewport = window.visualViewport
  if (!stage) return

  let positionFrame = 0
  let isFocused = false

  const positionAtPlayerKeyboardHeight = () => {
    positionFrame = 0
    if (!isFocused || document.activeElement !== input || getKeyboardHeight() <= 40) return
    const keyboardTop = (viewport?.offsetTop ?? 0) + (viewport?.height ?? window.innerHeight)
    const targetBottom = keyboardTop - ACTIVE_PLAYER_KEYBOARD_GAP
    const positionDifference = input.getBoundingClientRect().bottom - targetBottom
    const keyboardSpace = getKeyboardHeight() + ACTIVE_PLAYER_KEYBOARD_GAP
    stage.style.setProperty('--keyboard-position-space', `${keyboardSpace.toFixed(2)}px`)
    stage.scrollTop = Math.max(0, stage.scrollTop + positionDifference)
  }

  const schedulePosition = () => {
    if (positionFrame) cancelAnimationFrame(positionFrame)
    positionFrame = requestAnimationFrame(positionAtPlayerKeyboardHeight)
  }

  const handleFocus = () => {
    isFocused = true
    schedulePosition()
  }
  const handleBlur = () => {
    isFocused = false
    if (positionFrame) cancelAnimationFrame(positionFrame)
    positionFrame = 0
    stage.style.removeProperty('--keyboard-position-space')
  }
  const cleanup = () => {
    input.removeEventListener('focus', handleFocus)
    input.removeEventListener('blur', handleBlur)
    viewport?.removeEventListener('resize', schedulePosition)
    viewport?.removeEventListener('scroll', schedulePosition)
    window.removeEventListener('resize', schedulePosition)
    if (positionFrame) cancelAnimationFrame(positionFrame)
    stage.style.removeProperty('--keyboard-position-space')
    if (pendingKeyboardPositionCleanup === cleanup) pendingKeyboardPositionCleanup = undefined
  }

  input.addEventListener('focus', handleFocus)
  input.addEventListener('blur', handleBlur)
  viewport?.addEventListener('resize', schedulePosition)
  viewport?.addEventListener('scroll', schedulePosition)
  window.addEventListener('resize', schedulePosition)
  pendingKeyboardPositionCleanup = cleanup
}

function balancePrimaryProfilePreview(
  panel: HTMLElement,
  preview: HTMLElement,
  nameInput: HTMLInputElement,
) {
  const panelTop = panel.getBoundingClientRect().top
  const previewTop = preview.getBoundingClientRect().top
  const nameInputTop = nameInput.getBoundingClientRect().top
  const topGap = Math.max(0, previewTop - panelTop)
  const targetPreviewHeight = Math.max(preview.offsetHeight, nameInputTop - previewTop - topGap)
  const scale = Math.min(1.8, Math.max(1, targetPreviewHeight / preview.offsetHeight))
  preview.style.setProperty('--primary-preview-scale', scale.toFixed(4))
}

function renderProfileEditor() {
  const isPrimary = profileEditorContext.mode === 'primary'
  const isNew = profileEditorContext.mode === 'new-player'
  const storedProfile = isNew ? undefined : profileStore.profiles.find((profile) => profile.id === profileEditorContext.profileId)
  const draftProfile: StoredProfile = storedProfile ? { ...storedProfile, avatarId: storedProfile.avatarId ?? DEFAULT_AVATAR_ID } : { id: createId(), name: '', avatarId: DEFAULT_AVATAR_ID }
  let selectedAvatarId = draftProfile.avatarId ?? DEFAULT_AVATAR_ID
  const backTarget = isPrimary ? '' : profileEditorContext.mode === 'edit-player' ? gameRoute('-offline') : gameRoute('-profile-picker')

  const isAurora = appTheme === 'aurora'
  const fixedProfileSave = isPrimary && isAurora
  const accountRow = hasPermanentAccount()
    ? `<div class="profile-auth-row"><button class="game-button profile-auth-button" type="button" data-auth-action="logout">Logout</button></div>`
    : ''
  const profilePreview = `<div class="profile-preview" data-profile-preview style="--avatar-ring:${avatarColor(selectedAvatarId)}">${avatarVisualMarkup(selectedAvatarId)}</div>`
  const nameFields = `<label class="profile-name-label" for="profile-name">Spielername</label>
    <input class="profile-name-input" id="profile-name" name="profile-name" value="${escapeHtml(draftProfile.name)}" maxlength="24" autocomplete="nickname" placeholder="Spielername eingeben">`
  const skinName = avatarOptions.find((avatar) => avatar.id === visibleAvatarId(selectedAvatarId))?.label ?? 'Classic'
  setupShell(`${isPrimary ? '<div class="primary-profile-frame">' : ''}<form class="setup-panel profile-editor-panel${isPrimary ? ' primary-profile-editor-panel shared-main-panel' : ''}" data-profile-form>
    ${fixedProfileSave ? '<div class="aurora-profile-scroll-content">' : ''}
    ${accountRow}
    ${isPrimary ? '' : `<p class="eyebrow">${isNew ? 'Neues Spielerprofil' : 'Spielerprofil'}</p>
    <h2>${isNew ? 'Profil anlegen' : 'Profil bearbeiten'}</h2>`}
    ${isAurora ? `<div class="aurora-profile-identity">
      <div class="aurora-profile-character">${profilePreview}<span class="aurora-current-skin" data-profile-skin-name>${escapeHtml(skinName)}</span></div>
      <div class="aurora-profile-details">${nameFields}</div>
    </div>` : `${profilePreview}${nameFields}`}
    <fieldset class="avatar-fieldset"><legend>${appTheme === 'aurora' ? 'Octi-Sammlung · 20 Skins' : 'Profilbild'}</legend><div class="avatar-choice-grid">
      ${visibleAvatarOptions().map((avatar) => `<button class="avatar-choice ${visibleAvatarId(selectedAvatarId) === avatar.id ? 'is-selected' : ''}" type="button" data-avatar-id="${avatar.id}" aria-label="${avatar.label}" aria-pressed="${visibleAvatarId(selectedAvatarId) === avatar.id}"><span class="avatar-choice-visual" style="--avatar-ring:${avatar.color}">${avatarVisualMarkup(avatar.id)}</span>${appTheme === 'aurora' ? `<span class="aurora-skin-label">${avatar.label}</span>` : ''}</button>`).join('')}
    </div></fieldset>
    ${fixedProfileSave ? '</div><div class="aurora-profile-save-footer">' : ''}
    <button class="game-button primary profile-save-button" type="submit">Speichern</button>
    ${fixedProfileSave ? '</div>' : ''}
  </form>${isPrimary ? '</div>' : ''}`, backTarget, isPrimary ? 'Benutzerprofil' : 'Profil', 'BLOBBA', `profile-page${isPrimary ? ' primary-profile-page shared-main-layout' : ''}`, false)

  const preview = app.querySelector<HTMLElement>('[data-profile-preview]')!
  const input = app.querySelector<HTMLInputElement>('#profile-name')!
  const primaryPanel = app.querySelector<HTMLElement>('.primary-profile-editor-panel')
  if (primaryPanel && appTheme !== 'aurora') {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (primaryPanel.isConnected && preview.isConnected && input.isConnected) {
        balancePrimaryProfilePreview(primaryPanel, preview, input)
      }
    }))
  }
  bindProfileNameKeyboardPosition(input)
  app.querySelector<HTMLButtonElement>('[data-auth-action]')?.addEventListener('click', () => {
    if (hasPermanentAccount()) {
      void leaveCurrentOnlineGroup().then(async left => {
        if (!left) return
        await signOut()
        authSession = null
        renderProfileEditor()
      }).catch(error => {
        console.warn('[Auth] Abmelden fehlgeschlagen.', error)
        showHybridNotice('Abmelden fehlgeschlagen. Bitte versuche es erneut.')
      })
    }
  })
  app.querySelectorAll<HTMLButtonElement>('[data-avatar-id]').forEach((button) => button.addEventListener('click', () => {
    selectedAvatarId = button.dataset.avatarId || DEFAULT_AVATAR_ID
    app.querySelectorAll<HTMLButtonElement>('[data-avatar-id]').forEach((choice) => {
      const selected = (choice.dataset.avatarId || null) === visibleAvatarId(selectedAvatarId)
      choice.classList.toggle('is-selected', selected)
      choice.setAttribute('aria-pressed', String(selected))
    })
    preview.style.setProperty('--avatar-ring', avatarColor(selectedAvatarId))
    preview.innerHTML = avatarVisualMarkup(selectedAvatarId)
    const skinLabel = app.querySelector<HTMLElement>('[data-profile-skin-name]')
    if (skinLabel) skinLabel.textContent = avatarOptions.find((avatar) => avatar.id === visibleAvatarId(selectedAvatarId))?.label ?? 'Classic'
  }))
  app.querySelector<HTMLFormElement>('[data-profile-form]')!.addEventListener('submit', (event) => {
    event.preventDefault()
    const name = input.value.trim()
    if (isNew && !name) {
      input.setCustomValidity('Bitte gib einen Spielernamen ein.')
      input.reportValidity()
      return
    }
    input.setCustomValidity('')
    draftProfile.name = name
    draftProfile.avatarId = selectedAvatarId
    const nextStore = structuredClone(profileStore)
    if (isNew) {
      nextStore.profiles.push(draftProfile)
    } else {
      const updatedProfile = nextStore.profiles.find((profile) => profile.id === draftProfile.id)
      if (!updatedProfile) return
      updatedProfile.name = draftProfile.name
      updatedProfile.avatarId = draftProfile.avatarId
    }
    // Never claim success if browser storage was blocked or full.
    if (!saveLocalProfileStore(localProfileStorage, nextStore)) {
      input.setCustomValidity('Das Profil konnte nicht gespeichert werden. Bitte prüfe den Gerätespeicher und versuche es erneut.')
      input.reportValidity()
      return
    }
    profileStore = nextStore
    if (isNew) players.push(setupPlayerFromProfile(draftProfile))
    else syncSetupPlayers(draftProfile)
    if (isPrimary) onlineIdentityDraft = null
    playSound('ui-confirm')
    void trySyncRemoteProfile()
    window.location.hash = isPrimary ? '' : gameRoute('-offline')
  })
}

window.addEventListener('hashchange', () => {
  if (skipNextHashRender) {
    skipNextHashRender = false
    return
  }
  renderPage()
})
onAuthChanged((session) => {
  const changedUser = authSession?.user.id !== session?.user.id
  authSession = session
  if (!session && changedUser && authStateLoaded) clearCurrentOnlineGroup()
  // Initial profile restore and in-progress login each have their own handler.
  // Never auto-join an invite before the account's stored profile is loaded.
  // Token refreshes must not rebuild the game or erase local form input.
  if (changedUser && authStateLoaded && !authSubmitting && !onlineJoining) {
    window.setTimeout(async () => {
      if (currentUser()) {
        try { await restoreRemoteProfile(true) }
        catch (error) { console.warn('[Auth] Profil konnte nicht geladen werden.', error) }
      }
      const route = currentUser() ? takeOnlineAuthReturn() : null
      if (route && route !== window.location.hash) window.location.hash = route
      else renderPage()
    }, 0)
  }
})
if (!location.hash && (isStandaloneApp() || isTvBrowser())) {
  try {
    const route = localStorage.getItem(ACTIVE_ROUND_KEY)
    if ((route === '#klatschen' && (loadBlobbenGame() || rememberedRoomRoute()?.startsWith('#klatschen-'))) ||
        (route === '#busfahrer' && (loadBusfahrerGame() || rememberedRoomRoute()?.startsWith('#busfahrer-')))) {
      history.replaceState(null, '', route)
    }
  } catch { /* A fresh home screen remains available. */ }
}
restoreOnlineRoomRoute()
if (location.hash === '#klatschen') resumeBlobbenState = loadBlobbenGame()
if (location.hash === '#busfahrer') resumeBusfahrerState = loadBusfahrerGame()
void loadAuthState()
renderPage()
installAppUpdates({coldOnly: isStandaloneApp() && !isTvBrowser(), prepareReload: preserveRoundForUpdate})
