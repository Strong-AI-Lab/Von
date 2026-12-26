jest.mock('../workflowStudioAccess.js', () => ({ canUseWorkflowStudio: jest.fn(() => true) }));
import {
    retryConversationReadsAfterConnectionRecovery,
    __testOnly_buildThinkingProgressPresentation,
    __testOnly_buildThinkingCardProgressViewModel,
    __testOnly_buildRetainedThinkingCardRequestFromDebugData,
    __testOnly_createThinkingCardHistorySnapshot,
    __testOnly_syncThinkingCredentialProvenanceFromDebugData,
    __testOnly_buildThinkingDiagnosticsPayload,
    __testOnly_buildDiagnosticsExportRequestPayload,
    __testOnly_buildWorkflowMonitorExportPayload,
    __testOnly_buildWorkflowMonitorLocatorPayload,
    __testOnly_loadChatHistory,
    __testOnly_initializeConversationSituationPanel,
    __testOnly_applyConversationSituationPayload,
    __testOnly_buildConversationSituationExportPayload,
    __testOnly_refreshConversationSituation,
    __testOnly_resetConversationSituationState,
    __testOnly_refreshChatSessionTabs,
    __testOnly_refreshAvailableWorkflowDefinitions,
    __testOnly_refreshWorkflowCapabilityIndexStatus,
    __testOnly_refreshWorkflowStatusSnapshot,
    __testOnly_resetHistoryUiState,
    __testOnly_resetWorkflowDefinitionsState,
    __testOnly_resetWorkflowStatusState,
    __testOnly_formatAbsoluteTimestamp,
    __testOnly_formatThinkingEtaText,
    __testOnly_renderWorkflowDefinitionsBody,
    __testOnly_setActiveChatSession,
    __testOnly_updateExternalConversationUi,
    __testOnly_handleExternalConversationFile,
    __testOnly_setDisplayedHistorySession,
    __testOnly_setUnambiguousTimestampTooltip,
    __testOnly_setWorkflowShowDesigns,
    __testOnly_buildWorkflowStatusQuery,
    __testOnly_buildWorkflowStatusStreamQuery,
    __testOnly_applyWorkflowStatusUpdate,
    __testOnly_resetWorkflowCapabilityIndexState,
    __testOnly_setWorkflowCapabilityIndexPayload,
    __testOnly_setWorkflowMonitorGloballyFurled,
    __testOnly_buildLlmDebugMetadata,
    __testOnly_extractImageFilesFromClipboardEvent,
    __testOnly_convertInlineQuotedStrongSegmentsToButtons,
    __testOnly_convertQuotedInstructionBlockquotesToButtons,
    __testOnly_convertQuotedInstructionListItemsToButtons,
    __testOnly_clearLatestUnreadJumpState,
    __testOnly_convertReplyOptionsListsToButtons,
    __testOnly_deriveLlmDebugWarnings,
    __testOnly_hydrateChatConceptCartouches,
    __testOnly_jumpToLatestUnreadBoundary,
    __testOnly_shouldMaintainSharedConversationStreamForInputs,
    __testOnly_shouldRunSharedSessionBadgePollingForInputs,
    __testOnly_renderDisplayElementsIntoContainer,
    __testOnly_ensureScrollToEndButton,
    __testOnly_scrollConversationToEnd,
    __testOnly_scrollConversationToSessionList,
    __testOnly_setLatestUnreadBoundary,
    __testOnly_showNewSharedMessagesIndicator,
    __testOnly_appendMessage,
    __testOnly_toggleSpeakTurn,
    __testOnly_resetChatTtsState,
    __testOnly_updateScrollToEndButtonVisibility,
    __testOnly_reduceThinkingCardDisplayState,
    __testOnly_copyActiveThinkingDiagnostics,
    __testOnly_shouldAcceptThinkingProgressUpdate,
    __testOnly_applyImmediateThinkingTerminalOutcome,
    __testOnly_getForegroundTaskResultPollInitialDelayMs,
    __testOnly_getThinkingProgressPollFetchTimeoutMs,
    __testOnly_setThinkingCardRequests,
    __testOnly_setThinkingState,
    __testOnly_normaliseThinkingActivityHistory,
    __testOnly_renderThinkingCardBodyHTML,
    __testOnly_buildThinkingCriticViewModel,
    __testOnly_copyThinkingCriticDetails,
    __testOnly_renderThinkingLlmCallLogEntriesHTML,
    __testOnly_getThinkingPrecedenceTelemetry,
    __testOnly_refreshThinkingCardProgressUi,
    __testOnly_getThinkingCardMode,
    __testOnly_bindConceptSelectionClicks,
    __testOnly_bindThinkingCardControls,
    __testOnly_bindThinkingDiagnosticToggles,
    __testOnly_updateThinkingCardMeta,
    __testOnly_persistThinkingCardBodyHeightFromDom,
    __testOnly_syncThinkingCanonicalHistoriesFromProgress,
    __testOnly_syncThinkingCanonicalStateFromTurnExecutionDiagnostics,
    __testOnly_resetChatConceptMetaCaches,
    __testOnly_createChatSession,
    __testOnly_buildConversationLlmTelemetryLocatorPayload,
    __testOnly_buildConversationTelemetryAccessPayload,
    __testOnly_buildConversationLlmTelemetryPayload,
    __testOnly_buildConversationTelemetryExportPayload,
    __testOnly_getConversationTranscriptTurnsSnapshot,
    __testOnly_copyConversationInfoToClipboard,
    __testOnly_clearLlmDebugData,
    __testOnly_getLatestLlmExecutionTelemetry,
    __testOnly_resetChatRequestState,
    __testOnly_refreshConversationRuntimeCostSnapshot,
    __testOnly_setConversationRuntimeCostLiveSummary,
    __testOnly_getConversationRuntimeCostSnapshot,
    __testOnly_setSessionTabsCache,
    __testOnly_setTranscriptTurns,
    __test_only__rehydrateHistory,
    setLlmDebugDataForTurn,
    formatChatTimestamp,
    exportConversationMarkdown,
    sendMessage,
    switchToChatSession
} from '../chatTab.js';
import { initializePromptCartoucheOverlay } from '../components/promptCartoucheOverlay.js';

// Mock dependencies to avoid import errors
jest.mock('../apiService.js', () => {
    const actual = jest.requireActual('../apiService.js');
    return {
        ...actual,
        annotateTurn: jest.fn(),
        getUserContext: jest.fn(),
        getWindowSessionId: jest.fn(() => 'test-window-session'),
        postJson: jest.fn(),
        WINDOW_SESSION_HEADER: 'X-Window-Session-ID'
    };
});

describe('external conversation imports', () => {
    beforeEach(() => {
        document.body.innerHTML = `
            <button id="sendButton" type="button"></button>
            <button id="resetButton" type="button"></button>
            <button id="uploadFileButton" type="button"></button>
            <button id="dictateButton" type="button"></button>
            <button id="continueImportedConversationBtn" class="hidden" type="button"></button>
            <textarea id="promptInput" placeholder="Talk with Von here..."></textarea>
            <div id="chatSessionFocusChips"></div>
        `;
        __testOnly_setSessionTabsCache([
            {
                session_id: 'external-session',
                session_name: 'Imported session',
                external_conversation: {
                    read_only: true,
                    provider: 'codex'
                }
            }
        ]);
        __testOnly_setActiveChatSession('external-session', 'Imported session');
    });

    afterEach(() => {
        __testOnly_setActiveChatSession(null, null);
        __testOnly_setSessionTabsCache([]);
        jest.restoreAllMocks();
        delete global.fetch;
    });

    test('marks the imported snapshot read-only and exposes continuation', () => {
        __testOnly_updateExternalConversationUi();

        expect(document.getElementById('sendButton').disabled).toBe(true);
        expect(document.getElementById('sendButton').textContent).toBe('Read-only import');
        expect(document.getElementById('promptInput').disabled).toBe(true);
        expect(document.getElementById('resetButton').disabled).toBe(true);
        expect(document.getElementById('uploadFileButton').disabled).toBe(true);
        expect(document.getElementById('continueImportedConversationBtn').classList.contains('hidden')).toBe(false);
    });

    test('does not submit a prompt into an imported snapshot', async () => {
        document.getElementById('promptInput').disabled = false;
        document.getElementById('promptInput').value = 'Please continue';
        global.fetch = jest.fn();

        await sendMessage();

        expect(global.fetch).not.toHaveBeenCalled();
    });

    test('previews provenance and loss before an import can be cancelled', async () => {
        global.fetch = jest.fn().mockResolvedValue({
            ok: true,
            json: async () => ({
                success: true,
                dry_run: true,
                preview: {
                    action: 'new',
                    provider: 'claude_code',
                    source_title: 'Research chat',
                    loss_report: { projected_message_count: 4 }
                }
            })
        });
        const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false);
        const file = new File(['{}'], 'conversation.json', { type: 'application/json' });

        await __testOnly_handleExternalConversationFile(file);

        expect(global.fetch).toHaveBeenCalledTimes(1);
        expect(String(global.fetch.mock.calls[0][0])).toContain(
            '/api/session/import_external_conversation'
        );
        expect(confirm).toHaveBeenCalledWith(expect.stringContaining('4 visible messages'));
    });

    test('renders source actors without attributing them to Von or the custodian', () => {
        const scrollableField = document.createElement('div');
        scrollableField.id = 'scrollableField';
        document.body.appendChild(scrollableField);

        __test_only__rehydrateHistory(scrollableField, [
            {
                role: 'user',
                content: 'Historical human turn',
                timestamp: '2026-08-01T00:00:00Z',
                external_actor: {
                    actor_kind: 'unresolved_human',
                    display_name: 'Source user'
                }
            },
            {
                role: 'assistant',
                content: 'Historical agent turn',
                timestamp: '2026-08-01T00:00:01Z',
                external_actor: {
                    actor_kind: 'agent',
                    display_name: 'Codex'
                }
            }
        ], { scrollToBottom: false });

        const headers = Array.from(scrollableField.querySelectorAll('.message-header'))
            .map((header) => header.textContent);
        expect(headers[0]).toContain('Source user');
        expect(headers[1]).toContain('Codex');
        expect(headers[1]).not.toContain('Von •');
        expect(scrollableField.querySelector('.chat-edit-button')).toBeNull();
        expect(scrollableField.querySelector('.btn-delete-exchange')).toBeNull();
    });
});

describe('history LLM execution summary rehydration', () => {
    afterEach(() => {
        __testOnly_clearLlmDebugData();
        document.body.innerHTML = '';
    });

    test('restores bounded backup credential provenance without full debug data', () => {
        const scrollableField = document.createElement('div');
        scrollableField.id = 'scrollableField';
        document.body.appendChild(scrollableField);

        __test_only__rehydrateHistory(scrollableField, [
            {
                role: 'assistant',
                content: 'BACKUP-FOOTER-PASS',
                timestamp: '2026-09-03T15:38:44Z',
                turn_id: 'a-request-backup',
                history_location: {
                    session_id: 'session-backup',
                    history_index: 3
                },
                llm_execution_summary: {
                    schema_version: 'history_llm_execution_summary.v1',
                    model: 'gpt-5.6-luna',
                    llm_interaction: {
                        requested_model: 'gpt-5.6-luna',
                        calls: [
                            {
                                type: 'adaptive_turn_model_call',
                                model: 'gpt-5.6-luna',
                                provider: 'openai',
                                transport: {
                                    credential_source: 'backup',
                                    credential_failover_used: true,
                                    primary_credential_failure_kind: 'quota_exhausted'
                                }
                            }
                        ]
                    }
                }
            }
        ], { scrollToBottom: false });

        expect(__testOnly_getLatestLlmExecutionTelemetry()).toEqual(
            expect.objectContaining({
                actual_model: 'gpt-5.6-luna',
                actual_provider: 'openai',
                credential_source: 'backup',
                credential_failover_used: true,
                primary_credential_failure_kind: 'quota_exhausted'
            })
        );
    });
});

describe('conversation runtime cost persistence handover', () => {
    const storedSummary = (amount) => ({
        schema_version: 'llm_usage_cost_summary.v1',
        unique_call_count: 1,
        usage: { status: 'reported' },
        estimated_cost: {
            status: 'estimated',
            amount,
            known_amount: amount,
            currency: 'USD'
        }
    });

    const snapshotPayload = (amount, observed) => ({
        schema_version: 'conversation_runtime_cost_snapshot.v1',
        scope: { conversation_session_id: 'cost-session' },
        runtime: { pid: 42, started_at_utc: '2026-08-11T10:00:00Z' },
        conversation: storedSummary(amount),
        since_restart: storedSummary(amount),
        handover: { request_id: 'cost-request', observed }
    });

    const deferred = () => {
        let resolve;
        const promise = new Promise((settle) => { resolve = settle; });
        return { promise, resolve };
    };

    test('ignores a late excluded baseline after the durable handover response', async () => {
        const hadFetch = Object.prototype.hasOwnProperty.call(global, 'fetch');
        const originalFetch = global.fetch;
        global.fetch = undefined;
        __testOnly_setActiveChatSession('cost-session', 'Cost session');
        __testOnly_setConversationRuntimeCostLiveSummary(
            { sessionId: 'cost-session', clientRequestId: 'cost-request' },
            storedSummary(0.05),
            { active: false, reason: 'test_terminal_summary' }
        );

        const excluded = deferred();
        const handover = deferred();
        global.fetch = jest.fn()
            .mockImplementationOnce(() => excluded.promise)
            .mockImplementationOnce(() => handover.promise);

        const excludedRefresh = __testOnly_refreshConversationRuntimeCostSnapshot({
            excludeRequestId: 'cost-request',
            reason: 'test_active_baseline'
        });
        const handoverRefresh = __testOnly_refreshConversationRuntimeCostSnapshot({
            observeRequestId: 'cost-request',
            reason: 'test_terminal_handover'
        });

        handover.resolve({
            ok: true,
            json: async () => snapshotPayload(0.20, true)
        });
        await handoverRefresh;
        expect(__testOnly_getConversationRuntimeCostSnapshot()).toEqual(
            expect.objectContaining({
                baseline: expect.objectContaining({
                    conversation: expect.objectContaining({
                        estimated_cost: expect.objectContaining({ amount: 0.20 })
                    })
                }),
                live: null,
                loading: false,
                error: null
            })
        );

        excluded.resolve({
            ok: true,
            json: async () => snapshotPayload(0.15, false)
        });
        await excludedRefresh;
        const finalSnapshot = __testOnly_getConversationRuntimeCostSnapshot();
        expect(finalSnapshot.baseline.conversation.estimated_cost.amount).toBe(0.20);
        expect(finalSnapshot.live).toBeNull();
        expect(global.fetch.mock.calls[0][0]).toContain('exclude_request_id=cost-request');
        expect(global.fetch.mock.calls[1][0]).toContain('observe_request_id=cost-request');

        __testOnly_resetChatRequestState();
        if (hadFetch) global.fetch = originalFetch;
        else delete global.fetch;
    });
});
jest.mock('../domUtils.js', () => ({
    elements: {},
    getCurrentUserConceptId: jest.fn(),
    renderSpanSuggestions: jest.fn()
}));
jest.mock('../utils/sessionScopedStorage.js', () => ({
    getSessionScopedOrgId: jest.fn(() => null),
    getSessionScopedNamespace: jest.fn(),
    getSessionScopedOrgContext: jest.fn()
}));

beforeEach(() => {
    __testOnly_resetChatRequestState();
});
jest.mock('../utils/textDecorator.js', () => ({
    annotateElementText: jest.fn(),
    applyCartoucheAppearance: jest.fn(),
    cartouchifyElementText: jest.fn(),
    cartouchifyVontologyTokensInElement: jest.fn(),
    createVontologyAliasCartouche: jest.fn((conceptId, aliasText, meta = null) => {
        const idRaw = String(conceptId ?? '').trim();
        const fullId = idRaw.startsWith('#V#') ? idRaw : `#V#${idRaw}`;
        const button = globalThis.document.createElement('button');
        button.type = 'button';
        button.className = 'vontology-cartouche vontology-inline-alias-cartouche';
        button.dataset.fullConceptId = fullId;
        button.dataset.conceptId = fullId.startsWith('#V#') ? fullId.slice(3) : fullId;
        if (aliasText) button.dataset.aliasText = String(aliasText);
        button.textContent = meta?.name || fullId;
        return button;
    }),
    createVontologyCartouche: jest.fn((conceptId) => {
        const idRaw = String(conceptId ?? '').trim();
        const fullId = idRaw.startsWith('#V#') ? idRaw : `#V#${idRaw}`;
        const button = globalThis.document.createElement('button');
        button.type = 'button';
        button.className = 'vontology-cartouche';
        button.dataset.fullConceptId = fullId;
        button.dataset.conceptId = fullId.startsWith('#V#') ? fullId.slice(3) : fullId;
        button.textContent = fullId;
        return button;
    }),
    getCartoucheAppearanceSettings: jest.fn(() => ({
        useShortestName: false,
        showName: true,
        showId: true,
        showKind: true,
        kindAsBackground: false
    })),
    findPotentialConceptAliasMatches: jest.fn(() => []),
    normalisePotentialConceptId: jest.fn((value) => {
        let raw = String(value ?? '').trim();
        if (!raw) return '';
        if (/^[Vv]#/.test(raw)) raw = `#${raw}`;
        if (raw.startsWith('#v#')) raw = `#V#${raw.slice(3)}`;
        if (!raw.startsWith('#V#')) return '';
        raw = raw.replace(/[.,:;!?)}\]…]+$/g, '');
        return raw.startsWith('#V#') && raw.length > 3 ? raw : '';
    }),
    normalisePotentialConceptAlias: jest.fn((value) => {
        const raw = String(value ?? '').trim();
        return raw && /^[A-Za-z][A-Za-z0-9_./:–—-]*$/.test(raw) ? raw : '';
    }),
    replaceTextNodeWithVontologyAliasCartouches: jest.fn(() => []),
    linkifyVontologyTokensInElement: jest.fn()
}));

describe('formatChatTimestamp', () => {
    // Helper to create a date relative to now
    const createDate = (daysAgo, hours = 12, minutes = 0) => {
        const date = new Date();
        date.setDate(date.getDate() - daysAgo);
        date.setHours(hours, minutes, 0, 0);
        return date;
    };

    test('returns formatted time for today', () => {
        const today = new Date();
        const isoString = today.toISOString();
        const result = formatChatTimestamp(isoString);
        expect(result).toMatch(/^Today /);
    });

    test('returns formatted time for yesterday', () => {
        const yesterday = createDate(1);
        const isoString = yesterday.toISOString();
        const result = formatChatTimestamp(isoString);
        expect(result).toMatch(/^Yesterday /);
    });

    test('returns day and time for within a week', () => {
        const threeDaysAgo = createDate(3);
        const isoString = threeDaysAgo.toISOString();
        const result = formatChatTimestamp(isoString);
        expect(result).not.toContain('Today');
        expect(result).not.toContain('Yesterday');
        // Check for day name (Mon, Tue, etc.)
        const dayName = threeDaysAgo.toLocaleString([], { weekday: 'short' });
        expect(result).toContain(dayName);
    });

    test('returns date and time for older dates', () => {
        const tenDaysAgo = createDate(10);
        const isoString = tenDaysAgo.toISOString();
        const result = formatChatTimestamp(isoString);
        expect(result).not.toContain('Today');
        expect(result).not.toContain('Yesterday');
        const month = tenDaysAgo.toLocaleString([], { month: 'short' });
        expect(result).toContain(month);
    });
});

describe('clipboard image extraction for uploads', () => {
    afterEach(() => {
        jest.restoreAllMocks();
    });

    test('normalises unnamed clipboard image files into uploadable files', () => {
        jest.spyOn(Date, 'now').mockReturnValue(1735689600000);
        const rawClipboardFile = new File(['pixels'], '', { type: 'image/png' });
        const event = {
            clipboardData: {
                items: [
                    {
                        kind: 'file',
                        type: 'image/png',
                        getAsFile: () => rawClipboardFile
                    }
                ]
            }
        };

        const files = __testOnly_extractImageFilesFromClipboardEvent(event);
        expect(files).toHaveLength(1);
        expect(files[0].type).toBe('image/png');
        expect(files[0].name).toBe('pasted-image-1735689600000-1.png');
    });

    test('ignores non-image clipboard entries', () => {
        const event = {
            clipboardData: {
                items: [
                    {
                        kind: 'string',
                        type: 'text/plain',
                        getAsFile: () => null
                    },
                    {
                        kind: 'file',
                        type: 'application/pdf',
                        getAsFile: () => new File(['pdf'], 'doc.pdf', { type: 'application/pdf' })
                    }
                ]
            }
        };

        const files = __testOnly_extractImageFilesFromClipboardEvent(event);
        expect(files).toEqual([]);
    });

    test('falls back to clipboardData.files when clipboardData.items is unavailable', () => {
        const event = {
            clipboardData: {
                files: [
                    new File(['img'], 'clipboard-face.jpg', { type: 'image/jpeg' }),
                    new File(['txt'], 'notes.txt', { type: 'text/plain' })
                ]
            }
        };

        const files = __testOnly_extractImageFilesFromClipboardEvent(event);
        expect(files).toHaveLength(1);
        expect(files[0].name).toBe('clipboard-face.jpg');
        expect(files[0].type).toBe('image/jpeg');
    });
});

describe('timestamp tooltip formatting', () => {
    test('formats absolute timestamp with explicit timezone', () => {
        const formatted = __testOnly_formatAbsoluteTimestamp('2026-02-22T10:15:30Z');
        expect(typeof formatted).toBe('string');
        expect(formatted.length).toBeGreaterThan(0);
        expect(formatted).toMatch(/GMT|UTC|[+-]\d{1,2}/i);
    });

    test('applies keep-title tooltip attributes for absolute timestamp hints', () => {
        const el = document.createElement('span');
        __testOnly_setUnambiguousTimestampTooltip(el, '2026-02-22T10:15:30Z', 'Timestamp: ');

        const title = el.getAttribute('title');
        expect(title).toBeTruthy();
        expect(title).toContain('Timestamp: ');
        expect(el.getAttribute('data-keep-title')).toBe('true');
    });
});

describe('workflow status query scoping', () => {
    beforeEach(() => {
        const { getCurrentUserConceptId } = require('../domUtils.js');
        const {
            getSessionScopedNamespace,
            getSessionScopedOrgContext
        } = require('../utils/sessionScopedStorage.js');

        getCurrentUserConceptId.mockReset();
        getSessionScopedNamespace.mockReset();
        getSessionScopedOrgContext.mockReset();
    });

    test('uses namespace-only scoping when namespace is present', () => {
        const { getCurrentUserConceptId } = require('../domUtils.js');
        const {
            getSessionScopedNamespace,
            getSessionScopedOrgContext
        } = require('../utils/sessionScopedStorage.js');

        getSessionScopedNamespace.mockReturnValue('#V#michael_witbrock');
        getSessionScopedOrgContext.mockReturnValue({
            concept_id: '#V#university_of_auckland_strong_ai_lab'
        });
        getCurrentUserConceptId.mockReturnValue('#V#michael_witbrock');

        const query = __testOnly_buildWorkflowStatusQuery({ includeStatusFilter: true });
        const params = new URLSearchParams(query);

        expect(params.get('namespace')).toBe('#V#michael_witbrock');
        expect(params.get('status')).toContain('running');
        expect(params.has('org_id')).toBe(false);
        expect(params.has('user_id')).toBe(false);
    });

    test('falls back to user/org filters when namespace is unavailable', () => {
        const { getCurrentUserConceptId } = require('../domUtils.js');
        const {
            getSessionScopedNamespace,
            getSessionScopedOrgContext
        } = require('../utils/sessionScopedStorage.js');

        getSessionScopedNamespace.mockReturnValue('');
        getSessionScopedOrgContext.mockReturnValue({
            concept_id: '#V#university_of_auckland_strong_ai_lab'
        });
        getCurrentUserConceptId.mockReturnValue('#V#michael_witbrock');

        const query = __testOnly_buildWorkflowStatusQuery();
        const params = new URLSearchParams(query);

        expect(params.has('namespace')).toBe(false);
        expect(params.get('org_id')).toBe('#V#university_of_auckland_strong_ai_lab');
        expect(params.get('user_id')).toBe('#V#michael_witbrock');
    });

    test('workflow status stream query does not filter out terminal statuses', () => {
        const { getCurrentUserConceptId } = require('../domUtils.js');
        const {
            getSessionScopedNamespace,
            getSessionScopedOrgContext
        } = require('../utils/sessionScopedStorage.js');

        getSessionScopedNamespace.mockReturnValue('#V#michael_witbrock');
        getSessionScopedOrgContext.mockReturnValue({
            concept_id: '#V#university_of_auckland_strong_ai_lab'
        });
        getCurrentUserConceptId.mockReturnValue('#V#michael_witbrock');

        const query = __testOnly_buildWorkflowStatusStreamQuery();
        const params = new URLSearchParams(query);

        expect(params.get('namespace')).toBe('#V#michael_witbrock');
        expect(params.has('status')).toBe(false);
    });
});

describe('shared conversation stream eligibility', () => {
    test('requires active session, visible document, and shared session status', () => {
        expect(__testOnly_shouldMaintainSharedConversationStreamForInputs({
            sessionId: 'session-a',
            activeSessionId: 'session-a',
            isVisible: true,
            isSharedSession: true
        })).toBe(true);
    });

    test('rejects reconnect for non-active shared sessions', () => {
        expect(__testOnly_shouldMaintainSharedConversationStreamForInputs({
            sessionId: 'session-a',
            activeSessionId: 'session-b',
            isVisible: true,
            isSharedSession: true
        })).toBe(false);
    });

    test('rejects reconnect when tab is hidden', () => {
        expect(__testOnly_shouldMaintainSharedConversationStreamForInputs({
            sessionId: 'session-a',
            activeSessionId: 'session-a',
            isVisible: false,
            isSharedSession: true
        })).toBe(false);
    });
});

describe('shared session badge polling eligibility', () => {
    test('runs polling only when visible', () => {
        expect(__testOnly_shouldRunSharedSessionBadgePollingForInputs({
            isVisible: true
        })).toBe(true);
        expect(__testOnly_shouldRunSharedSessionBadgePollingForInputs({
            isVisible: false
        })).toBe(false);
    });
});

describe('workflow monitor concept links', () => {
    beforeEach(() => {
        document.body.innerHTML = `
            <div id="workflowStatusPanel"></div>
            <div id="workflowStatusBody"></div>
            <button id="workflowStatusRefresh"></button>
            <button id="workflowStatusToggleAvailable"></button>
            <button id="workflowStatusFurlToggle"></button>
            <input id="workflowStatusShowDesigns" type="checkbox" />
        `;
        __testOnly_setWorkflowShowDesigns(false);
    });

    test('renders workflow concept links and dispatches concept selection event on click', () => {
        const onSelect = jest.fn();
        document.addEventListener('von:selectConceptById', onSelect);

        __testOnly_renderWorkflowDefinitionsBody([
            {
                workflow_id: '#V#chat_assistant_workflow',
                description: 'Base chat assistant workflow.',
                initial_state: 'completed',
                source: 'built_in'
            }
        ]);

        const links = document.querySelectorAll('.workflow-status-concept-link');
        expect(links.length).toBeGreaterThan(0);

        const nameLink = Array.from(links).find((el) => el.textContent?.includes('chat assistant workflow'));
        expect(nameLink).toBeTruthy();
        expect(nameLink.dataset.conceptId).toBe('#V#chat_assistant_workflow');

        nameLink.dispatchEvent(new MouseEvent('click', { bubbles: true }));

        expect(onSelect).toHaveBeenCalledTimes(1);
        const eventArg = onSelect.mock.calls[0][0];
        expect(eventArg.detail.conceptId).toBe('#V#chat_assistant_workflow');
        expect(eventArg.detail.createConceptTab).toBe(true);

        document.removeEventListener('von:selectConceptById', onSelect);
    });

    test('renders non-executable design artifact label with hyphenation', () => {
        __testOnly_setWorkflowShowDesigns(true);
        __testOnly_renderWorkflowDefinitionsBody([
            {
                workflow_id: '#V#chat_assistant_workflow',
                description: 'Base chat assistant workflow.',
                initial_state: 'completed',
                source: 'built_in',
                is_executable: false,
                executability_reason: 'non_executable_design_artifact',
                executability_detail: 'workflow_has_no_steps'
            }
        ]);

        const badge = document.querySelector('.workflow-status-badge');
        expect(badge).toBeTruthy();
        expect(badge.textContent).toContain('non-executable design artifact');
    });

    test('exports workflow monitor payload with namespace and rendered workflow IDs', () => {
        const { getSessionScopedNamespace } = require('../utils/sessionScopedStorage.js');
        const { getCurrentUserConceptId } = require('../domUtils.js');
        getSessionScopedNamespace.mockReturnValue('#V#michael_witbrock');
        getCurrentUserConceptId.mockReturnValue('#V#michael_witbrock');

        __testOnly_setWorkflowShowDesigns(false);
        __testOnly_renderWorkflowDefinitionsBody([
            {
                workflow_id: '#V#salient_predicate_governance_workflow',
                description: 'Salient workflow.',
                initial_state: '#V#salience_step_identify_type',
                source: 'vontology',
                is_executable: false,
                executability_reason: 'workflow_step_partially_vacuous'
            }
        ]);

        const payload = __testOnly_buildWorkflowMonitorExportPayload();
        expect(payload.namespace_context.namespace).toBe('#V#michael_witbrock');
        expect(payload.namespace_context.user_id).toBe('#V#michael_witbrock');
        expect(payload.monitor_state.mode).toBe('available_workflows');
        expect(payload.monitor_state.show_designs).toBe(false);
        expect(payload.definitions_snapshot.rendered_workflow_ids).toContain('#V#salient_predicate_governance_workflow');
    });

    test('exports workflow monitor MCP access with executable status-scoped instance calls', () => {
        const { getSessionScopedNamespace } = require('../utils/sessionScopedStorage.js');
        getSessionScopedNamespace.mockReturnValue('#V#michael_witbrock@university_of_auckland_strong_ai_lab');

        const payload = __testOnly_buildWorkflowMonitorLocatorPayload();

        expect(payload.mcp_access.workflow_list_definitions).toEqual(expect.objectContaining({
            tool_name: 'workflow_list_definitions',
            arguments: { limit: 200 },
            purpose: expect.stringContaining('capability_matrix')
        }));
        expect(payload.mcp_access.workflow_list_pending_instances).toEqual(expect.objectContaining({
            tool_name: 'workflow_list_instances',
            arguments: expect.objectContaining({
                namespace: '#V#michael_witbrock@university_of_auckland_strong_ai_lab',
                status: 'pending',
                limit: 200
            })
        }));
        expect(payload.mcp_access.workflow_list_running_instances.arguments.status).toBe('running');
        expect(payload.mcp_access.workflow_list_paused_instances.arguments.status).toBe('paused');
        expect(payload.mcp_access.workflow_list_instances).toBeUndefined();
    });

    test('hides design artefacts by default in available workflows list', () => {
        __testOnly_setWorkflowShowDesigns(false);
        __testOnly_renderWorkflowDefinitionsBody([
            {
                workflow_id: '#V#chat_assistant_workflow',
                description: 'Base chat assistant workflow.',
                initial_state: 'completed',
                source: 'built_in',
                is_executable: false,
                executability_reason: 'non_executable_design_artifact'
            },
            {
                workflow_id: '#V#salient_predicate_governance_workflow',
                description: 'Salient workflow.',
                initial_state: '#V#salience_step_identify_type',
                source: 'vontology',
                is_executable: false,
                executability_reason: 'workflow_step_partially_vacuous'
            }
        ]);

        const rows = document.querySelectorAll('.workflow-status-item');
        expect(rows.length).toBe(1);
        expect(document.body.textContent).toContain('salient predicate governance workflow');
        expect(document.body.textContent).not.toContain('chat assistant workflow');
    });

    test('shows design artefacts when show-designs is enabled', () => {
        __testOnly_setWorkflowShowDesigns(true);
        __testOnly_renderWorkflowDefinitionsBody([
            {
                workflow_id: '#V#chat_assistant_workflow',
                description: 'Base chat assistant workflow.',
                initial_state: 'completed',
                source: 'built_in',
                is_executable: false,
                executability_reason: 'non_executable_design_artifact'
            },
            {
                workflow_id: '#V#salient_predicate_governance_workflow',
                description: 'Salient workflow.',
                initial_state: '#V#salience_step_identify_type',
                source: 'vontology',
                is_executable: false,
                executability_reason: 'workflow_step_partially_vacuous'
            }
        ]);

        const rows = document.querySelectorAll('.workflow-status-item');
        expect(rows.length).toBe(2);
        expect(document.body.textContent).toContain('salient predicate governance workflow');
        expect(document.body.textContent).toContain('chat assistant workflow');
    });

    test('shows episodes count and disables episodes button when count is zero', () => {
        __testOnly_setWorkflowShowDesigns(true);
        __testOnly_renderWorkflowDefinitionsBody([
            {
                workflow_id: '#V#salient_predicate_governance_workflow',
                description: 'Salient workflow.',
                initial_state: '#V#salience_step_identify_type',
                source: 'vontology',
                is_executable: false,
                executability_reason: 'workflow_step_partially_vacuous',
                episodes_count: 0
            }
        ]);

        expect(document.body.textContent).toContain('Episodes: 0');
        const episodesButton = document.querySelector('.workflow-status-episodes-btn');
        expect(episodesButton).toBeTruthy();
        expect(episodesButton.disabled).toBe(true);
    });

    test('enables episodes button and renders per-card copy button when episodes exist', () => {
        __testOnly_setWorkflowShowDesigns(true);
        __testOnly_renderWorkflowDefinitionsBody([
            {
                workflow_id: '#V#salient_predicate_governance_workflow',
                description: 'Salient workflow.',
                initial_state: '#V#salience_step_identify_type',
                source: 'vontology',
                is_executable: false,
                executability_reason: 'workflow_step_partially_vacuous',
                episodes_count: 5
            }
        ]);

        expect(document.body.textContent).toContain('Episodes: 5');
        const episodesButton = document.querySelector('.workflow-status-episodes-btn');
        expect(episodesButton).toBeTruthy();
        expect(episodesButton.disabled).toBe(false);

        const copyButton = document.querySelector('.workflow-status-copy-card-json-btn');
        expect(copyButton).toBeTruthy();
        expect(copyButton.textContent).toContain('Copy JSON');
    });

    test('shows scoped vs total episode summary when totals differ', () => {
        __testOnly_setWorkflowShowDesigns(true);
        __testOnly_renderWorkflowDefinitionsBody([
            {
                workflow_id: '#V#salient_predicate_governance_workflow',
                description: 'Salient workflow.',
                initial_state: '#V#salience_step_identify_type',
                source: 'vontology',
                is_executable: false,
                executability_reason: 'workflow_step_partially_vacuous',
                attempts: 12,
                completions: 6,
                failures: 4,
                in_progress: 2,
                terminal_success_rate: 0.6,
                episodes_count: 8
            }
        ]);

        expect(document.body.textContent).toContain('Episodes: 8 scoped (12 total)');
        expect(document.body.textContent).toContain('Uses: 12');
        expect(document.body.textContent).toContain('Succeeded: 6');
        expect(document.body.textContent).toContain('Failed: 4');
        expect(document.body.textContent).toContain('Open: 2');
        expect(document.body.textContent).toContain('Terminal success: 60%');
    });
});

describe('workflow monitor capability-index warning cartouche', () => {
    beforeEach(() => {
        document.body.innerHTML = `
            <div id="workflowStatusPanel"></div>
            <div id="workflowStatusBody"></div>
            <button id="workflowStatusRefresh"></button>
            <button id="workflowStatusToggleAvailable"></button>
            <input id="workflowStatusShowDesigns" type="checkbox" />
        `;
        __testOnly_resetWorkflowDefinitionsState();
        __testOnly_resetWorkflowStatusState();
        __testOnly_resetWorkflowCapabilityIndexState();
    });

    afterEach(() => {
        __testOnly_resetWorkflowDefinitionsState();
        __testOnly_resetWorkflowStatusState();
        __testOnly_resetWorkflowCapabilityIndexState();
    });

    test('renders a warning cartouche in available-workflows mode when the capability index is not ready', () => {
        __testOnly_setWorkflowCapabilityIndexPayload({
            ready: false,
            status: 'error',
            summary: 'Workflow capability index not ready.',
            detail: 'Last build failed: OpenAI quota exhausted (insufficient_quota).',
            last_error: 'OpenAI quota exhausted (insufficient_quota)',
            startup_check: {
                checked_at_utc: '2026-04-22T01:02:03Z'
            },
            checked_at_utc: '2026-04-22T01:03:04Z',
            size: 0
        });

        __testOnly_renderWorkflowDefinitionsBody([]);

        const bodyText = document.getElementById('workflowStatusBody').textContent;
        expect(bodyText).toContain('Workflow capability index not ready');
        expect(bodyText).toContain('insufficient_quota');
        expect(bodyText).toContain('Checked:');
        expect(bodyText).toContain('Fetched:');
        const exportPayload = __testOnly_buildWorkflowMonitorExportPayload();
        expect(exportPayload.capability_index.ready).toBe(false);
        expect(exportPayload.monitor_state.capability_index_error).toBeNull();
    });

    test('renders the same warning cartouche in active-workflows mode', () => {
        __testOnly_setWorkflowCapabilityIndexPayload({
            ready: false,
            status: 'building',
            summary: 'Workflow capability index still building.',
            detail: 'Workflow discovery is waiting on the authoritative capability index to finish building.',
            size: 0
        });

        __testOnly_applyWorkflowStatusUpdate({
            instance_id: 'wf-capability-warning',
            workflow_id: '#V#turn_pipeline_monitoring_workflow',
            status: 'running',
            current_state: 'check_capability_index',
            progress: { current: 1, total: 3 }
        });

        const bodyText = document.getElementById('workflowStatusBody').textContent;
        expect(bodyText).toContain('Workflow capability index still building');
        expect(bodyText).toContain('turn pipeline monitoring workflow');
        const exportPayload = __testOnly_buildWorkflowMonitorExportPayload();
        expect(exportPayload.capability_index.status).toBe('building');
    });

    test('renders automatic rebuild state without asking the user to repair the index', () => {
        __testOnly_setWorkflowCapabilityIndexPayload({
            ready: false,
            status: 'rebuilding',
            warning_level: 'warning',
            summary: 'Workflow capability index rebuilding.',
            detail: 'Von detected an incompatible persisted workflow capability index and started an automatic background rebuild.',
            size: 62,
            auto_rebuild: {
                attempt_count: 1,
                last_status: 'started',
                last_started_at_utc: '2026-04-24T09:17:45.000Z'
            }
        });

        __testOnly_renderWorkflowDefinitionsBody([]);

        const bodyText = document.getElementById('workflowStatusBody').textContent;
        expect(bodyText).toContain('Workflow capability index rebuilding');
        expect(bodyText).toContain('automatic background rebuild');
        expect(bodyText).not.toContain('requires rebuild');
        const exportPayload = __testOnly_buildWorkflowMonitorExportPayload();
        expect(exportPayload.capability_index.auto_rebuild.last_status).toBe('started');
    });

    test('does not regress to an older capability snapshot accepted after a newer shared status', () => {
        __testOnly_setWorkflowCapabilityIndexPayload({
            ready: true,
            status: 'ready',
            summary: 'Workflow capability index ready.',
            checked_at_utc: '2026-04-24T07:19:41.000Z'
        });
        __testOnly_setWorkflowCapabilityIndexPayload({
            ready: false,
            status: 'building',
            summary: 'Stale workflow capability index state.',
            checked_at_utc: '2026-04-24T07:18:41.000Z'
        });

        __testOnly_renderWorkflowDefinitionsBody([]);

        const exportPayload = __testOnly_buildWorkflowMonitorExportPayload();
        expect(exportPayload.capability_index).toMatchObject({
            ready: true,
            status: 'ready',
            checked_at_utc: '2026-04-24T07:19:41.000Z'
        });
        expect(document.getElementById('workflowStatusBody').textContent)
            .not.toContain('Stale workflow capability index state');
    });
});

describe('workflow monitor capability-index polling and global furl', () => {
    async function flushMicrotasks() {
        for (let count = 0; count < 8; count += 1) {
            await Promise.resolve();
        }
    }

    beforeEach(() => {
        jest.useFakeTimers();
        document.body.innerHTML = `
            <div id="workflowStatusPanel"></div>
            <div id="workflowStatusBody"></div>
            <button id="workflowStatusRefresh"></button>
            <button id="workflowStatusToggleAvailable"></button>
            <button id="workflowStatusFurlToggle"></button>
            <input id="workflowStatusShowDesigns" type="checkbox" />
        `;
        __testOnly_resetWorkflowDefinitionsState();
        __testOnly_resetWorkflowStatusState();
        __testOnly_resetWorkflowCapabilityIndexState();
    });

    afterEach(() => {
        __testOnly_resetWorkflowDefinitionsState();
        __testOnly_resetWorkflowStatusState();
        __testOnly_resetWorkflowCapabilityIndexState();
        delete global.fetch;
        jest.useRealTimers();
    });

    test('polls a not-ready capability index once per minute and clears the warning after readiness', async () => {
        global.fetch = jest.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => ({
                ready: true,
                status: 'ready',
                summary: 'Workflow capability index ready.',
                size: 62,
                checked_at_utc: '2026-04-24T07:19:41.000Z'
            })
        });

        __testOnly_setWorkflowCapabilityIndexPayload({
            ready: false,
            status: 'building',
            summary: 'Workflow capability index still building.',
            detail: 'Workflow discovery is waiting on the authoritative capability index to finish building.',
            size: 62,
            checked_at_utc: '2026-04-24T07:18:41.000Z'
        });
        __testOnly_renderWorkflowDefinitionsBody([]);

        expect(document.getElementById('workflowStatusBody').textContent).toContain(
            'Workflow capability index still building'
        );
        let exportPayload = __testOnly_buildWorkflowMonitorExportPayload();
        expect(exportPayload.monitor_state.capability_index_poll_active).toBe(true);
        expect(exportPayload.monitor_state.capability_index_poll_interval_ms).toBe(60000);

        jest.advanceTimersByTime(60000);
        await flushMicrotasks();

        expect(global.fetch).toHaveBeenCalledTimes(1);
        expect(global.fetch.mock.calls[0][0]).toBe('/api/workflows/capability-index/status');
        expect(document.getElementById('workflowStatusBody').textContent).not.toContain(
            'Workflow capability index still building'
        );
        exportPayload = __testOnly_buildWorkflowMonitorExportPayload();
        expect(exportPayload.capability_index.ready).toBe(true);
        expect(exportPayload.monitor_state.capability_index_poll_active).toBe(false);
    });

    test('coalesces concurrent capability-index status refreshes', async () => {
        let resolveFetch;
        global.fetch = jest.fn(() => new Promise((resolve) => {
            resolveFetch = resolve;
        }));

        const first = __testOnly_refreshWorkflowCapabilityIndexStatus({ silent: true });
        const second = __testOnly_refreshWorkflowCapabilityIndexStatus({ silent: true });

        await flushMicrotasks();
        expect(global.fetch).toHaveBeenCalledTimes(1);

        resolveFetch({
            ok: true,
            status: 200,
            json: async () => ({
                ready: true,
                status: 'ready',
                summary: 'Workflow capability index ready.'
            })
        });

        await Promise.all([first, second]);
        expect(global.fetch).toHaveBeenCalledTimes(1);
    });

    test('skips quiet capability-index refreshes during the cooldown window', async () => {
        global.fetch = jest.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => ({
                ready: true,
                status: 'ready',
                summary: 'Workflow capability index ready.'
            })
        });

        __testOnly_setWorkflowCapabilityIndexPayload({
            ready: false,
            status: 'building',
            summary: 'Workflow capability index still building.'
        });

        const result = await __testOnly_refreshWorkflowCapabilityIndexStatus({ silent: true });

        expect(result.status).toBe('building');
        expect(global.fetch).not.toHaveBeenCalled();
    });

    test('manual capability-index refresh bypasses browser and server caches', async () => {
        global.fetch = jest.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => ({
                ready: true,
                status: 'ready',
                summary: 'Workflow capability index ready.'
            })
        });

        __testOnly_setWorkflowCapabilityIndexPayload({
            ready: false,
            status: 'building',
            summary: 'Workflow capability index still building.'
        });

        await __testOnly_refreshWorkflowCapabilityIndexStatus({ silent: true, force: true });

        expect(global.fetch).toHaveBeenCalledTimes(1);
        expect(global.fetch.mock.calls[0][0]).toBe('/api/workflows/capability-index/status?nocache=1');
    });

    test('renders capability-index status fetch timeouts without exposing the raw abort message', async () => {
        global.fetch = jest.fn((_url, options = {}) => new Promise((_resolve, reject) => {
            const signal = options.signal;
            if (signal && typeof signal.addEventListener === 'function') {
                signal.addEventListener('abort', () => {
                    const err = new Error('signal is aborted without reason');
                    err.name = 'AbortError';
                    reject(err);
                }, { once: true });
            }
        }));

        const refreshPromise = __testOnly_refreshWorkflowCapabilityIndexStatus();
        await flushMicrotasks();
        jest.advanceTimersByTime(8000);
        await refreshPromise;

        const bodyText = document.getElementById('workflowStatusBody').textContent;
        expect(bodyText).toContain('Capability index status unavailable');
        expect(bodyText).toContain('request timed out after 8s');
        expect(bodyText).not.toContain('signal is aborted without reason');
        const exportPayload = __testOnly_buildWorkflowMonitorExportPayload();
        expect(exportPayload.monitor_state.capability_index_error).toContain('request timed out after 8s');
    });

    test('global furl hides active groups and capability-index warning without polling while furled', async () => {
        global.fetch = jest.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => ({ items: [] })
        });

        __testOnly_setWorkflowCapabilityIndexPayload({
            ready: false,
            status: 'building',
            summary: 'Workflow capability index still building.',
            detail: 'Workflow discovery is waiting on the authoritative capability index to finish building.',
            size: 62
        });
        __testOnly_applyWorkflowStatusUpdate({
            instance_id: 'wf-furl-1',
            workflow_id: '#V#workflow_introspection_maintenance_workflow',
            status: 'running',
            current_state: 'diagnose',
            progress: { current: 1, total: 7, updated_at: '2026-03-20T07:05:19.686Z' }
        });
        __testOnly_applyWorkflowStatusUpdate({
            instance_id: 'wf-furl-2',
            workflow_id: '#V#workflow_introspection_maintenance_workflow',
            status: 'running',
            current_state: 'diagnose',
            progress: { current: 2, total: 7, updated_at: '2026-03-20T07:06:19.686Z' }
        });

        expect(document.getElementById('workflowStatusBody').textContent).toContain(
            'Workflow capability index still building'
        );
        expect(document.querySelectorAll('.workflow-status-group')).toHaveLength(1);
        expect(document.querySelector('.workflow-status-group-body').classList.contains('is-collapsed')).toBe(true);
        let exportPayload = __testOnly_buildWorkflowMonitorExportPayload();
        expect(exportPayload.monitor_state.active_live_refresh_timer_active).toBe(true);
        expect(exportPayload.monitor_state.capability_index_poll_active).toBe(true);

        __testOnly_setWorkflowMonitorGloballyFurled(true);

        const furlButton = document.getElementById('workflowStatusFurlToggle');
        expect(furlButton.getAttribute('aria-label')).toBe('Unfurl workflow monitor');
        expect(furlButton.textContent).toBe('');
        expect(furlButton.getAttribute('aria-expanded')).toBe('false');
        expect(document.getElementById('workflowStatusBody').textContent).not.toContain(
            'Workflow capability index still building'
        );
        expect(document.querySelectorAll('.workflow-status-group')).toHaveLength(0);
        exportPayload = __testOnly_buildWorkflowMonitorExportPayload();
        expect(exportPayload.monitor_state.global_furled).toBe(true);
        expect(exportPayload.monitor_state.active_live_refresh_timer_active).toBe(false);
        expect(exportPayload.monitor_state.capability_index_poll_active).toBe(false);

        jest.advanceTimersByTime(60000);
        await flushMicrotasks();
        expect(global.fetch).not.toHaveBeenCalled();

        __testOnly_setWorkflowMonitorGloballyFurled(false);

        expect(furlButton.getAttribute('aria-label')).toBe('Furl workflow monitor');
        expect(furlButton.textContent).toBe('');
        expect(furlButton.getAttribute('aria-expanded')).toBe('true');
        expect(document.getElementById('workflowStatusBody').textContent).toContain(
            'Workflow capability index still building'
        );
        expect(document.querySelectorAll('.workflow-status-group')).toHaveLength(1);
        expect(document.querySelector('.workflow-status-group-body').classList.contains('is-collapsed')).toBe(true);
        exportPayload = __testOnly_buildWorkflowMonitorExportPayload();
        expect(exportPayload.monitor_state.global_furled).toBe(false);
        expect(exportPayload.monitor_state.active_live_refresh_timer_active).toBe(true);
        expect(exportPayload.monitor_state.capability_index_poll_active).toBe(true);

        jest.advanceTimersByTime(750);
        await flushMicrotasks();
        expect(global.fetch).toHaveBeenCalledTimes(1);
        expect(global.fetch.mock.calls[0][0]).toContain('/api/workflows/instances?');
    });
});

describe('workflow monitor definitions refresh contention handling', () => {
    async function flushMicrotasks() {
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();
    }

    beforeEach(() => {
        jest.useFakeTimers();
        document.body.innerHTML = `
            <div id="workflowStatusPanel"></div>
            <div id="workflowStatusBody"></div>
            <button id="workflowStatusRefresh"></button>
            <button id="workflowStatusToggleAvailable"></button>
            <input id="workflowStatusShowDesigns" type="checkbox" />
        `;
        __testOnly_resetWorkflowDefinitionsState();
        __testOnly_renderWorkflowDefinitionsBody([]);
    });

    afterEach(() => {
        jest.useRealTimers();
        delete global.fetch;
        __testOnly_resetWorkflowDefinitionsState();
    });

    test('treats refresh-in-progress response as transient and auto-retries with bounded delay', async () => {
        let fetchCount = 0;
        global.fetch = jest.fn(() => {
            fetchCount += 1;
            if (fetchCount === 1) {
                return Promise.resolve({
                    ok: false,
                    status: 503,
                    headers: {
                        get: (name) => (String(name).toLowerCase() === 'retry-after' ? '1' : null)
                    },
                    json: async () => ({
                        error: 'workflow_definitions_refresh_in_progress',
                        detail: 'Workflow definitions refresh is already running; retry shortly.',
                        retry_after_seconds: 1
                    })
                });
            }
            return Promise.resolve({
                ok: true,
                status: 200,
                headers: { get: () => null },
                json: async () => ({
                    items: [
                        {
                            workflow_id: '#V#demo_retry_workflow',
                            description: 'Retry test workflow.',
                            initial_state: 'pending',
                            source: 'built_in'
                        }
                    ]
                })
            });
        });

        await __testOnly_refreshAvailableWorkflowDefinitions();

        expect(fetchCount).toBe(1);
        expect(document.getElementById('workflowStatusBody').textContent).toContain(
            'Workflow definitions are refreshing, retrying'
        );
        const contentionExport = __testOnly_buildWorkflowMonitorExportPayload();
        expect(contentionExport.definitions_snapshot.payload.error).toBe(
            'workflow_definitions_refresh_in_progress'
        );
        expect(contentionExport.definitions_snapshot.payload.retry_after_seconds).toBe(1);
        expect(contentionExport.definitions_snapshot.payload.retry_attempt).toBe(1);

        jest.advanceTimersByTime(1100);
        await flushMicrotasks();

        expect(fetchCount).toBe(2);
        expect(document.getElementById('workflowStatusBody').textContent).toContain(
            'demo retry workflow'
        );
        const successExport = __testOnly_buildWorkflowMonitorExportPayload();
        expect(successExport.monitor_state.available_error).toBeNull();
    });

    test('shows cached workflows while a stale background refresh completes', async () => {
        let fetchCount = 0;
        global.fetch = jest.fn(() => {
            fetchCount += 1;
            if (fetchCount === 1) {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    headers: { get: () => null },
                    json: async () => ({
                        items: [
                            {
                                workflow_id: '#V#cached_workflow',
                                description: 'Cached workflow.',
                                initial_state: 'start',
                                source: 'built_in'
                            }
                        ],
                        cache: {
                            state: 'stale',
                            refresh_in_progress: true,
                            retry_after_seconds: 1
                        }
                    })
                });
            }
            return Promise.resolve({
                ok: true,
                status: 200,
                headers: { get: () => null },
                json: async () => ({
                    items: [
                        {
                            workflow_id: '#V#fresh_workflow',
                            description: 'Fresh workflow.',
                            initial_state: 'ready',
                            source: 'built_in'
                        }
                    ],
                    cache: {
                        state: 'fresh',
                        refresh_in_progress: false
                    }
                })
            });
        });

        await __testOnly_refreshAvailableWorkflowDefinitions();

        expect(fetchCount).toBe(1);
        expect(document.getElementById('workflowStatusBody').textContent).toContain(
            'Showing cached workflow definitions while the monitor refreshes in the background'
        );
        expect(document.getElementById('workflowStatusBody').textContent).toContain(
            'cached workflow'
        );
        const staleExport = __testOnly_buildWorkflowMonitorExportPayload();
        expect(staleExport.monitor_state.available_notice).toContain('Showing cached workflow definitions');
        expect(staleExport.definitions_snapshot.payload.cache.state).toBe('stale');

        jest.advanceTimersByTime(1100);
        await flushMicrotasks();

        expect(fetchCount).toBe(2);
        expect(document.getElementById('workflowStatusBody').textContent).toContain(
            'fresh workflow'
        );
        const successExport = __testOnly_buildWorkflowMonitorExportPayload();
        expect(successExport.monitor_state.available_notice).toBeNull();
    });

    test('keeps late actor-scoped definitions capability data out of shared status', async () => {
        sessionStorage.setItem('von_current_user', JSON.stringify({ concept_id: '#V#actor_a' }));
        __testOnly_resetWorkflowCapabilityIndexState();
        let resolveDefinitionsFetch;
        global.fetch = jest.fn(() => new Promise((resolve) => {
            resolveDefinitionsFetch = resolve;
        }));

        const actorADefinitionsRefresh = __testOnly_refreshAvailableWorkflowDefinitions();

        sessionStorage.setItem('von_current_user', JSON.stringify({ concept_id: '#V#actor_b' }));
        __testOnly_setWorkflowCapabilityIndexPayload({
            ready: true,
            status: 'ready',
            summary: 'Actor B canonical status',
            checked_at_utc: '2026-07-14T05:00:00Z',
        });
        resolveDefinitionsFetch({
            ok: true,
            status: 200,
            headers: { get: () => null },
            json: async () => ({
                items: [],
                capability_index: {
                    ready: false,
                    status: 'error',
                    summary: 'Late actor A projection',
                    checked_at_utc: '2026-07-14T05:01:00Z',
                },
            }),
        });

        await actorADefinitionsRefresh;

        const exportPayload = __testOnly_buildWorkflowMonitorExportPayload();
        expect(exportPayload.capability_index).toMatchObject({
            ready: true,
            status: 'ready',
            summary: 'Actor B canonical status',
        });
        expect(exportPayload.definitions_snapshot.payload.capability_index).toMatchObject({
            ready: false,
            status: 'error',
            summary: 'Late actor A projection',
        });

        __testOnly_resetWorkflowCapabilityIndexState();
        sessionStorage.removeItem('von_current_user');
    });

    test('treats timeout as transient and retries before surfacing a hard timeout', async () => {
        let fetchCount = 0;
        global.fetch = jest.fn(() => {
            fetchCount += 1;
            if (fetchCount === 1) {
                const err = new Error('timeout');
                err.name = 'AbortError';
                return Promise.reject(err);
            }
            return Promise.resolve({
                ok: true,
                status: 200,
                headers: { get: () => null },
                json: async () => ({
                    items: [
                        {
                            workflow_id: '#V#timeout_recovery_workflow',
                            description: 'Recovered after timeout.',
                            initial_state: 'ready',
                            source: 'built_in'
                        }
                    ],
                    cache: {
                        state: 'fresh',
                        refresh_in_progress: false
                    }
                })
            });
        });

        await __testOnly_refreshAvailableWorkflowDefinitions();

        expect(fetchCount).toBe(1);
        expect(document.getElementById('workflowStatusBody').textContent).toContain(
            'Workflow definitions are taking longer than expected. Retrying in'
        );
        const timeoutExport = __testOnly_buildWorkflowMonitorExportPayload();
        expect(timeoutExport.monitor_state.available_notice).toContain('Retrying');
        expect(timeoutExport.definitions_snapshot.payload.error).toBe(
            'workflow_definitions_request_timed_out'
        );

        jest.advanceTimersByTime(1300);
        await flushMicrotasks();

        expect(fetchCount).toBe(2);
        expect(document.getElementById('workflowStatusBody').textContent).toContain(
            'timeout recovery workflow'
        );
        const successExport = __testOnly_buildWorkflowMonitorExportPayload();
        expect(successExport.monitor_state.available_error).toBeNull();
        expect(successExport.monitor_state.available_notice).toBeNull();
    });

    test('keeps hard error state for non-contention 5xx responses', async () => {
        global.fetch = jest.fn(() => Promise.resolve({
            ok: false,
            status: 500,
            headers: { get: () => null },
            json: async () => ({
                error: 'workflow_definitions_fetch_failed',
                detail: 'Workflow registry unavailable'
            })
        }));

        await __testOnly_refreshAvailableWorkflowDefinitions();
        jest.advanceTimersByTime(3000);
        await flushMicrotasks();

        expect(global.fetch).toHaveBeenCalledTimes(1);
        expect(document.getElementById('workflowStatusBody').textContent).toContain(
            'Could not load available workflows: Workflow registry unavailable'
        );
        const exportPayload = __testOnly_buildWorkflowMonitorExportPayload();
        expect(exportPayload.definitions_snapshot.payload.error).toBe(
            'workflow_definitions_fetch_failed'
        );
        expect(exportPayload.definitions_snapshot.payload.status).toBe(500);
    });
});

describe('workflow monitor active snapshot degradation handling', () => {
    test('mobile or denied Studio cannot fetch even when an old tab remains active', async () => {
        const { canUseWorkflowStudio } = require('../workflowStudioAccess.js');
        canUseWorkflowStudio.mockReturnValue(false);
        try {
            document.body.innerHTML = '<section id="workflowStudioTab" class="tab-content active"><div id="workflowStatusPanel"><div id="workflowStatusBody"></div></div></section>';
            global.fetch = jest.fn();
            await __testOnly_refreshWorkflowStatusSnapshot();
            await __testOnly_refreshAvailableWorkflowDefinitions();
            await __testOnly_refreshWorkflowCapabilityIndexStatus({ force: true });
            expect(global.fetch).not.toHaveBeenCalled();
        } finally {
            canUseWorkflowStudio.mockReturnValue(true);
        }
    });

    test('does not fetch snapshots or definitions while the Studio tab is inactive', async () => {
        document.body.innerHTML = '<section id="workflowStudioTab" class="tab-content"><div id="workflowStatusPanel"><div id="workflowStatusBody"></div></div></section>';
        __testOnly_resetWorkflowStatusState();
        __testOnly_resetWorkflowDefinitionsState();
        global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ items: [] }) });
        await __testOnly_refreshWorkflowStatusSnapshot();
        await __testOnly_refreshAvailableWorkflowDefinitions();
        expect(global.fetch).not.toHaveBeenCalled();
        document.getElementById('workflowStudioTab').classList.add('active');
        await __testOnly_refreshWorkflowStatusSnapshot();
        expect(global.fetch.mock.calls.some(([url]) => url.startsWith('/api/workflows/instances?'))).toBe(true);
    });

    async function flushMicrotasks() {
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();
    }

    beforeEach(() => {
        jest.useFakeTimers();
        document.body.innerHTML = `
            <div id="workflowStatusPanel"></div>
            <div id="workflowStatusBody"></div>
            <button id="workflowStatusRefresh"></button>
            <button id="workflowStatusToggleAvailable"></button>
            <input id="workflowStatusShowDesigns" type="checkbox" />
        `;
        __testOnly_resetWorkflowDefinitionsState();
        __testOnly_resetWorkflowStatusState();
    });

    afterEach(() => {
        jest.useRealTimers();
        delete global.fetch;
        __testOnly_resetWorkflowDefinitionsState();
        __testOnly_resetWorkflowStatusState();
    });

    test('auto-retries retryable active snapshot failures and clears the banner after a later success', async () => {
        let fetchCount = 0;
        global.fetch = jest.fn(() => {
            fetchCount += 1;
            if (fetchCount === 1) {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    headers: { get: () => null },
                    json: async () => ({
                        items: [
                            {
                                instance_id: 'wf-1',
                                workflow_id: '#V#demo_retry_workflow',
                                status: 'running',
                                current_state: 'waiting_for_input',
                                progress: { current: 1, total: 2 }
                            }
                        ]
                    })
                });
            }
            if (fetchCount === 2) {
                return Promise.resolve({
                    ok: false,
                    status: 503,
                    headers: {
                        get: (name) => (String(name).toLowerCase() === 'retry-after' ? '1' : null)
                    },
                    json: async () => ({
                        items: [],
                        count: 0,
                        degraded: true,
                        retryable: true,
                        retry_after_seconds: 1,
                        error: 'Workflow monitor temporarily unavailable; please retry.',
                        detail: 'server selection timeout while reading workflow_instances'
                    })
                });
            }
            return Promise.resolve({
                ok: true,
                status: 200,
                headers: { get: () => null },
                json: async () => ({
                    items: [
                        {
                            instance_id: 'wf-1',
                            workflow_id: '#V#demo_retry_workflow',
                            status: 'running',
                            current_state: 'resumed_after_retry',
                            progress: { current: 2, total: 2 }
                        }
                    ]
                })
            });
        });

        await __testOnly_refreshWorkflowStatusSnapshot();
        expect(document.getElementById('workflowStatusBody').textContent).toContain(
            'demo retry workflow'
        );
        expect(document.getElementById('workflowStatusBody').textContent).toContain('wf-1');

        await __testOnly_refreshWorkflowStatusSnapshot();

        const bodyText = document.getElementById('workflowStatusBody').textContent;
        expect(bodyText).toContain('showing live updates while retrying');
        expect(bodyText).toContain('demo retry workflow');
        expect(fetchCount).toBe(2);
        const payload = __testOnly_buildWorkflowMonitorExportPayload();
        expect(payload.monitor_state.active_loading).toBe(false);
        expect(payload.monitor_state.active_notice).toContain('retrying in 1.2s');
        expect(payload.active_instances_snapshot.payload.retryable).toBe(true);
        expect(payload.active_instances_snapshot.payload.retry_scheduled_in_ms).toBe(1200);

        jest.advanceTimersByTime(1300);
        await flushMicrotasks();

        expect(fetchCount).toBe(3);
        expect(document.getElementById('workflowStatusBody').textContent).toContain(
            'resumed_after_retry'
        );
        expect(document.getElementById('workflowStatusBody').textContent).not.toContain(
            'snapshot unavailable'
        );
    });

    test('keeps retrying retryable active snapshot failures while the monitor stays visible', async () => {
        let fetchCount = 0;
        global.fetch = jest.fn(() => {
            fetchCount += 1;
            return Promise.resolve({
                ok: false,
                status: 503,
                headers: { get: () => null },
                json: async () => ({
                    items: [],
                    count: 0,
                    degraded: true,
                    retryable: true,
                    error: 'Workflow monitor temporarily unavailable; please retry.',
                    detail: 'read circuit open'
                })
            });
        });

        await __testOnly_refreshWorkflowStatusSnapshot();
        expect(fetchCount).toBe(1);

        for (let attempt = 0; attempt < 4; attempt += 1) {
            jest.runOnlyPendingTimers();
            await flushMicrotasks();
        }

        expect(fetchCount).toBe(5);
        const payload = __testOnly_buildWorkflowMonitorExportPayload();
        expect(payload.monitor_state.active_notice).toContain('retrying in 8s');
        expect(payload.monitor_state.active_notice).not.toContain('Press Refresh');
        expect(payload.active_instances_snapshot.payload.retry_attempt).toBe(5);
        expect(payload.active_instances_snapshot.payload.retry_scheduled_in_ms).toBe(8000);
    });

    test('refreshes the active snapshot with an active-status filter', async () => {
        global.fetch = jest.fn().mockResolvedValue({
            ok: true,
            status: 200,
            headers: { get: () => null },
            json: async () => ({
                items: [],
                count: 0
            })
        });

        await __testOnly_refreshWorkflowStatusSnapshot();

        expect(global.fetch).toHaveBeenCalledTimes(1);
        const requestUrl = new URL(global.fetch.mock.calls[0][0], 'http://localhost');
        expect(requestUrl.searchParams.get('status')).toBe('pending,running,paused');
    });

    test('shows visible refresh state while an active snapshot request is in flight', async () => {
        let resolveFetch;
        global.fetch = jest.fn(() => new Promise((resolve) => {
            resolveFetch = resolve;
        }));

        const refreshPromise = __testOnly_refreshWorkflowStatusSnapshot();

        expect(document.getElementById('workflowStatusRefresh').disabled).toBe(true);
        expect(document.getElementById('workflowStatusRefresh').textContent).toBe('Refreshing...');
        expect(document.getElementById('workflowStatusBody').textContent).toContain(
            'Refreshing workflow monitor'
        );

        resolveFetch({
            ok: true,
            status: 200,
            headers: { get: () => null },
            json: async () => ({ items: [] })
        });
        await refreshPromise;

        expect(document.getElementById('workflowStatusRefresh').disabled).toBe(false);
        expect(document.getElementById('workflowStatusRefresh').textContent).toBe('Refresh');
        expect(document.getElementById('workflowStatusBody').textContent).toContain(
            'No active workflows'
        );
    });

    test('renders separate instance identifiers when two active instances share the same workflow', async () => {
        global.fetch = jest.fn(() => Promise.resolve({
            ok: false,
            status: 503,
            headers: { get: () => null },
            json: async () => ({
                items: [],
                count: 0,
                degraded: true,
                retryable: true,
                error: 'Workflow monitor temporarily unavailable; please retry.',
                detail: 'read circuit open'
            })
        }));

        await __testOnly_refreshWorkflowStatusSnapshot();

        __testOnly_applyWorkflowStatusUpdate({
            instance_id: 'wf-dup-1',
            workflow_id: '#V#jira_task_full_reconciliation_workflow',
            status: 'running',
            current_state: '#V#jira_task_full_reconciliation_refresh_recent_updates_step',
            progress: { current: 1, total: 5 }
        });
        __testOnly_applyWorkflowStatusUpdate({
            instance_id: 'wf-dup-2',
            workflow_id: '#V#jira_task_full_reconciliation_workflow',
            status: 'running',
            current_state: '#V#jira_task_full_reconciliation_refresh_recent_updates_step',
            progress: { current: 1, total: 5 }
        });

        const bodyText = document.getElementById('workflowStatusBody').textContent;
        expect(bodyText).toContain('showing live updates');
        expect(bodyText).toContain('wf-dup-1');
        expect(bodyText).toContain('wf-dup-2');
        expect(document.querySelectorAll('.workflow-status-group').length).toBe(1);
        const groupToggle = document.querySelector('.workflow-status-group-toggle');
        expect(groupToggle).toBeTruthy();
        expect(groupToggle.getAttribute('aria-expanded')).toBe('false');
        expect(document.querySelectorAll('.workflow-status-item').length).toBe(2);
    });

    test('expands a grouped workflow section when the fold toggle is clicked', async () => {
        global.fetch = jest.fn(() => Promise.resolve({
            ok: false,
            status: 503,
            headers: { get: () => null },
            json: async () => ({
                items: [],
                count: 0,
                degraded: true,
                retryable: true,
                error: 'Workflow monitor temporarily unavailable; please retry.',
                detail: 'read circuit open'
            })
        }));

        await __testOnly_refreshWorkflowStatusSnapshot();

        __testOnly_applyWorkflowStatusUpdate({
            instance_id: 'wf-group-1',
            workflow_id: '#V#workflow_introspection_maintenance_workflow',
            status: 'running',
            current_state: 'diagnose',
            progress: { current: 1, total: 7, updated_at: '2026-03-20T07:05:19.686Z' }
        });
        __testOnly_applyWorkflowStatusUpdate({
            instance_id: 'wf-group-2',
            workflow_id: '#V#workflow_introspection_maintenance_workflow',
            status: 'running',
            current_state: 'diagnose',
            progress: { current: 1, total: 7, updated_at: '2026-03-20T07:06:19.686Z' }
        });

        const toggle = document.querySelector('.workflow-status-group-toggle');
        const groupBody = document.querySelector('.workflow-status-group-body');
        expect(toggle).toBeTruthy();
        expect(groupBody).toBeTruthy();
        expect(toggle.getAttribute('aria-expanded')).toBe('false');
        expect(groupBody.classList.contains('is-collapsed')).toBe(true);

        toggle.dispatchEvent(new MouseEvent('click', { bubbles: true }));

        const expandedToggle = document.querySelector('.workflow-status-group-toggle');
        const expandedGroupBody = document.querySelector('.workflow-status-group-body');
        expect(expandedToggle.getAttribute('aria-expanded')).toBe('true');
        expect(expandedGroupBody.classList.contains('is-collapsed')).toBe(false);
    });

    test('renders workflow monitor timestamps with an explicit timezone label', async () => {
        global.fetch = jest.fn(() => Promise.resolve({
            ok: false,
            status: 503,
            headers: { get: () => null },
            json: async () => ({
                items: [],
                count: 0,
                degraded: true,
                retryable: true,
                error: 'Workflow monitor temporarily unavailable; please retry.',
                detail: 'read circuit open'
            })
        }));

        await __testOnly_refreshWorkflowStatusSnapshot();

        __testOnly_applyWorkflowStatusUpdate({
            instance_id: 'wf-tz-1',
            workflow_id: '#V#workflow_introspection_maintenance_workflow',
            status: 'running',
            current_state: 'diagnose',
            progress: { current: 1, total: 7, updated_at: '2026-03-20T07:05:19.686Z' }
        });

        const bodyText = document.getElementById('workflowStatusBody').textContent;
        expect(bodyText).toContain('Updated:');
        expect(bodyText).toMatch(/Updated:\s+.*(?:GMT|UTC|[+-]\d{1,2})/i);
    });

    test('preserves richer snapshot fields when a thinner live status event arrives', async () => {
        global.fetch = jest.fn(() => Promise.resolve({
            ok: true,
            status: 200,
            headers: { get: () => null },
            json: async () => ({
                items: [
                    {
                        instance_id: 'wf-merge-1',
                        workflow_id: '#V#workflow_introspection_maintenance_workflow',
                        status: 'running',
                        current_state: 'diagnose',
                        created_at: '2026-03-20T07:03:29.141Z',
                        started_at: '2026-03-20T07:03:33.986Z',
                        progress: {
                            current: 1,
                            total: 7,
                            message: 'diagnose',
                            updated_at: '2026-03-20T07:05:19.686Z'
                        },
                        max_retries: 5
                    }
                ],
                count: 1
            })
        }));

        await __testOnly_refreshWorkflowStatusSnapshot();

        __testOnly_applyWorkflowStatusUpdate({
            instance_id: 'wf-merge-1',
            workflow_id: '#V#workflow_introspection_maintenance_workflow',
            status: 'running',
            current_state: 'ready_to_report',
            progress: {
                current: 2,
                total: 7,
                message: 'ready_to_report'
            }
        });

        const payload = __testOnly_buildWorkflowMonitorExportPayload();
        expect(payload.active_instances_snapshot.items).toHaveLength(1);
        expect(payload.active_instances_snapshot.items[0].current_state).toBe('ready_to_report');
        expect(payload.active_instances_snapshot.items[0].created_at).toBe('2026-03-20T07:03:29.141Z');
        expect(payload.active_instances_snapshot.items[0].started_at).toBe('2026-03-20T07:03:33.986Z');
        expect(payload.active_instances_snapshot.items[0].max_retries).toBe(5);
        expect(payload.active_instances_snapshot.items[0].progress.updated_at).toBe('2026-03-20T07:05:19.686Z');
    });

    test('silently refreshes the monitor after a new live workflow event adds an active instance', async () => {
        global.fetch = jest.fn(() => Promise.resolve({
            ok: true,
            status: 200,
            headers: { get: () => null },
            json: async () => ({
                items: [
                    {
                        instance_id: 'wf-live-1',
                        workflow_id: '#V#jira_task_full_reconciliation_workflow',
                        status: 'running',
                        current_state: 'refreshed_from_snapshot',
                        created_at: '2026-03-22T10:00:00.000Z',
                        progress: {
                            current: 1,
                            total: 5,
                            message: 'refreshed_from_snapshot',
                            updated_at: '2026-03-22T10:00:01.000Z'
                        }
                    }
                ],
                count: 1
            })
        }));

        __testOnly_applyWorkflowStatusUpdate({
            instance_id: 'wf-live-1',
            workflow_id: '#V#jira_task_full_reconciliation_workflow',
            status: 'running',
            current_state: 'from_stream',
            updated_at: '2026-03-22T10:00:00.500Z'
        });

        expect(global.fetch).not.toHaveBeenCalled();
        expect(document.getElementById('workflowStatusBody').textContent).toContain('from_stream');

        jest.advanceTimersByTime(800);
        await flushMicrotasks();

        expect(global.fetch).toHaveBeenCalledTimes(1);
        expect(document.getElementById('workflowStatusBody').textContent).toContain('refreshed_from_snapshot');
        const payload = __testOnly_buildWorkflowMonitorExportPayload();
        expect(payload.active_instances_snapshot.items[0].created_at).toBe('2026-03-22T10:00:00.000Z');
        expect(payload.active_instances_snapshot.items[0].progress.updated_at).toBe('2026-03-22T10:00:01.000Z');
    });
});

describe('conversation situation affordance', () => {
    const situationPayload = (overrides = {}) => ({
        history: [],
        segments_returned: 0,
        total_segments: 0,
        has_more_history: false,
        conversation_situation: {
            text: 'The user and Von are planning <img src=x onerror="alert(1)"> together.',
            revision: 3,
            source: 'adaptive_turn',
            updated_by: '#V#user',
            updated_at: '2026-07-29T09:00:00+00:00',
            source_request_id: 'request-situation-3'
        },
        conversation_observations: [
            {
                schema_version: 'conversation_observation.v1',
                observation_id: 'effect:paper-representation',
                kind: 'durable_effect_terminal',
                observed_at_utc: '2026-07-29T09:01:00Z',
                capability_name: 'represent_paper',
                terminal_status: 'completed',
                changed: true
            }
        ],
        conversation_observation_state: {
            schema_version: 'conversation_observation_state.v1',
            retained_count: 1,
            total_count: 4,
            omitted_count: 3,
            retention_limit: 12
        },
        ...overrides
    });

    beforeEach(() => {
        const { getUserContext, postJson } = require('../apiService.js');
        getUserContext.mockReturnValue({
            user_id: '#V#user',
            org_id: '#V#org',
            language: 'en-NZ',
            gmail_profile: null
        });
        postJson.mockResolvedValue({ status: 'updated' });
        document.body.innerHTML = `
            <button id="conversationSituationToggleBtn" type="button"
                aria-expanded="false" aria-controls="conversationSituationPanel">
                Situation
                <span id="conversationSituationBadge" class="hidden"></span>
            </button>
            <section id="conversationSituationPanel" class="hidden" role="dialog">
                <button id="conversationSituationRefreshBtn" type="button">Refresh</button>
                <button id="conversationSituationCopyBtn" type="button" data-copy-json-role="copy-json">Copy JSON</button>
                <button id="conversationSituationCloseBtn" type="button">Close</button>
                <p id="conversationSituationStatus" role="status" aria-live="polite"></p>
                <div id="conversationSituationBody" aria-busy="false"></div>
            </section>
            <div id="scrollableField"><div class="message-container">Old transcript</div></div>
            <div id="historyBanner" class="history-banner hidden">
                <span id="historyBannerText"></span>
                <button id="loadOlderHistoryBtn" type="button"></button>
            </div>
            <div id="chat-history-length"></div>
        `;
        __testOnly_resetHistoryUiState();
        __testOnly_resetWorkflowStatusState();
        __testOnly_resetConversationSituationState();
        __testOnly_setActiveChatSession('session-1', 'Session 1');
        __testOnly_initializeConversationSituationPanel();
    });

    afterEach(() => {
        delete global.fetch;
        __testOnly_resetHistoryUiState();
        __testOnly_resetWorkflowStatusState();
        __testOnly_resetConversationSituationState();
        __testOnly_setActiveChatSession(null, null);
    });

    test('shows inspectable situation, provenance, retention, and safe exact observations even with an empty transcript', async () => {
        let historyFetchCount = 0;
        let resolvePanelRefresh;
        global.fetch = jest.fn((url) => {
            if (typeof url === 'string' && url.startsWith('/von/api/session/context')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        user_id: '#V#user',
                        organisation_id: '#V#org',
                        namespace: '#V#user@org'
                    })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/history?')) {
                historyFetchCount += 1;
                const historyResponse = {
                    ok: true,
                    status: 200,
                    json: async () => situationPayload()
                };
                if (historyFetchCount > 1) {
                    return new Promise((resolve) => {
                        resolvePanelRefresh = () => resolve(historyResponse);
                    });
                }
                return Promise.resolve(historyResponse);
            }
            return Promise.resolve({ ok: true, json: async () => ({}) });
        });

        const loaded = await __testOnly_loadChatHistory({ segments: 1 });
        document.getElementById('conversationSituationToggleBtn').click();
        await Promise.resolve();
        await Promise.resolve();

        const panel = document.getElementById('conversationSituationPanel');
        const body = document.getElementById('conversationSituationBody');
        const panelText = panel.textContent;
        expect(loaded).toBe(true);
        expect(panel.classList.contains('hidden')).toBe(false);
        expect(document.getElementById('conversationSituationToggleBtn').getAttribute('aria-expanded')).toBe('true');
        expect(document.getElementById('conversationSituationBadge').textContent).toBe('r3');
        expect(panelText).toContain('The user and Von are planning <img src=x onerror="alert(1)"> together.');
        expect(panel.querySelector('img')).toBeNull();
        expect(panel.hasAttribute('aria-live')).toBe(false);
        expect(document.getElementById('conversationSituationStatus').textContent).toBe(
            'Refreshing the shared situation…'
        );
        expect(document.getElementById('conversationSituationStatus').textContent).not.toContain(
            'planning <img'
        );
        expect(body.getAttribute('aria-busy')).toBe('true');
        expect(panelText).toContain('Revision');
        expect(panelText).toContain('request-situation-3');
        expect(panelText).toContain('Recent exact observations (1)');
        expect(panelText).toContain('4 total · limit 12');
        expect(panelText).toContain('3 older observations were omitted by retention.');
        expect(panelText).toContain('Durable effect terminal');
        expect(panelText).toContain('represent_paper');

        await new Promise(resolve => setTimeout(resolve, 0));
        expect(typeof resolvePanelRefresh).toBe('function');
        resolvePanelRefresh();
        await new Promise(resolve => setTimeout(resolve, 0));
        expect(document.getElementById('conversationSituationStatus').textContent).toBe(
            'Conversation situation refreshed.'
        );
        expect(body.getAttribute('aria-busy')).toBe('false');
    });

    test('replaces the visible carrier immediately when the active session changes', () => {
        __testOnly_applyConversationSituationPayload(situationPayload(), 'session-1');
        expect(document.getElementById('conversationSituationBody').textContent).toContain(
            'planning <img'
        );

        __testOnly_setActiveChatSession('session-2', 'Session 2');

        const bodyText = document.getElementById('conversationSituationBody').textContent;
        expect(bodyText).toContain('Loading the selected conversation situation');
        expect(bodyText).not.toContain('planning <img');
        expect(document.getElementById('conversationSituationBadge').classList.contains('hidden')).toBe(true);
    });

    test('merges situation revisions and observation totals without regressing either', () => {
        __testOnly_applyConversationSituationPayload(situationPayload(), 'session-1');
        __testOnly_applyConversationSituationPayload(situationPayload({
            conversation_situation: {
                text: 'A newer situation with an older observation snapshot.',
                revision: 4,
                source: 'adaptive_turn',
                updated_by: '#V#user',
                updated_at: '2026-07-29T09:05:00+00:00'
            },
            conversation_observations: [],
            conversation_observation_state: {
                retained_count: 0,
                total_count: 2,
                omitted_count: 2,
                retention_limit: 12
            }
        }), 'session-1');
        __testOnly_applyConversationSituationPayload(situationPayload({
            conversation_situation: {
                text: 'A stale situation attached to newer observations.',
                revision: 2,
                source: 'adaptive_turn',
                updated_by: '#V#user',
                updated_at: '2026-07-29T09:06:00+00:00'
            },
            conversation_observation_state: {
                retained_count: 1,
                total_count: 5,
                omitted_count: 4,
                retention_limit: 12
            }
        }), 'session-1');

        const exported = __testOnly_buildConversationSituationExportPayload('session-1');
        expect(exported.conversation_situation.text).toBe(
            'A newer situation with an older observation snapshot.'
        );
        expect(exported.conversation_situation.revision).toBe(4);
        expect(exported.conversation_observation_state.total_count).toBe(5);
        expect(exported.conversation_observations).toHaveLength(1);
    });

    test('shows one append-only late workflow outcome and preserves it on history reload', async () => {
        const lateObservation = {
            schema_version: 'conversation_observation.v1',
            observation_id: 'late-workflow-observation-1',
            kind: 'durable_workflow_terminal',
            observed_at_utc: '2026-07-29T09:11:00Z',
            request_id: 'request-late-workflow-1',
            effect_id: 'effect-late-workflow-1',
            capability_name: 'Represent a person',
            workflow_id: '#V#person_representation_workflow',
            instance_id: 'instance-late-workflow-1',
            terminal_status: 'completed',
            effect_status: 'succeeded',
            domain_postcondition_status: 'not_established_by_workflow_terminal'
        };
        const payload = situationPayload({
            history: [
                {
                    role: 'assistant',
                    content: 'The workflow is still running.',
                    timestamp: '2026-07-29T09:10:00Z',
                    llm_debug_data: { request_id: 'request-late-workflow-1' }
                }
            ],
            conversation_observations: [lateObservation],
            conversation_observation_state: {
                retained_count: 1,
                total_count: 1,
                omitted_count: 0,
                retention_limit: 12
            }
        });
        __testOnly_setDisplayedHistorySession('session-1');
        __testOnly_applyConversationSituationPayload(payload, 'session-1');
        __testOnly_applyConversationSituationPayload(payload, 'session-1');

        let cards = document.querySelectorAll('.chat-late-workflow-outcome');
        expect(cards).toHaveLength(1);
        expect(cards[0].textContent).toContain(
            'Represent a person completed after the original response.'
        );
        expect(cards[0].textContent).toContain(
            'does not by itself prove every requested knowledge change'
        );
        __testOnly_setTranscriptTurns([]);
        const visibleTranscript = __testOnly_getConversationTranscriptTurnsSnapshot();
        const lateTranscriptTurn = visibleTranscript.find(turn => turn.message.includes(
            'Represent a person completed after the original response.'
        ));
        expect(lateTranscriptTurn).toBeDefined();

        global.fetch = jest.fn((url) => {
            if (typeof url === 'string' && url.startsWith('/von/api/session/context')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        user_id: '#V#user',
                        organisation_id: '#V#org',
                        namespace: '#V#user@org'
                    })
                });
            }
            return Promise.resolve({
                ok: true,
                status: 200,
                json: async () => payload
            });
        });
        expect(await __testOnly_loadChatHistory({ segments: 1 })).toBe(true);

        cards = document.querySelectorAll('.chat-late-workflow-outcome');
        expect(cards).toHaveLength(1);
        expect(cards[0].dataset.conversationObservationId).toBe(
            'late-workflow-observation-1'
        );
    });

    test('terminal workflow SSE refreshes the matching conversation once without a prompt', async () => {
        const latePayload = situationPayload({
            conversation_observations: [
                {
                    observation_id: 'late-workflow-observation-sse',
                    kind: 'durable_workflow_terminal',
                    observed_at_utc: '2026-07-29T09:12:00Z',
                    request_id: 'request-late-workflow-sse',
                    workflow_id: '#V#person_representation_workflow',
                    instance_id: 'instance-late-workflow-sse',
                    terminal_status: 'completed',
                    effect_status: 'succeeded',
                    domain_postcondition_status: 'not_established_by_workflow_terminal'
                }
            ],
            conversation_observation_state: {
                retained_count: 1,
                total_count: 1,
                omitted_count: 0,
                retention_limit: 12
            }
        });
        __testOnly_setDisplayedHistorySession('session-1');
        setLlmDebugDataForTurn('history-assistant-late-sse', {
            request_id: 'request-late-workflow-sse'
        });
        let historyReads = 0;
        global.fetch = jest.fn((url) => {
            if (typeof url === 'string' && url.startsWith('/von/api/session/context')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        user_id: '#V#user',
                        organisation_id: '#V#org',
                        namespace: '#V#user@org'
                    })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/history?')) {
                historyReads += 1;
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    json: async () => latePayload
                });
            }
            return Promise.resolve({ ok: true, json: async () => ({}) });
        });
        const terminalEvent = {
            instance_id: 'instance-late-workflow-sse',
            workflow_id: '#V#person_representation_workflow',
            status: 'completed',
            source_event_type: 'conversation_turn',
            source_event_id: 'request-late-workflow-sse'
        };

        __testOnly_applyWorkflowStatusUpdate(terminalEvent);
        __testOnly_applyWorkflowStatusUpdate(terminalEvent);
        await new Promise(resolve => setTimeout(resolve, 0));
        await new Promise(resolve => setTimeout(resolve, 0));

        expect(historyReads).toBe(1);
        expect(document.querySelectorAll('.chat-late-workflow-outcome')).toHaveLength(1);
        expect(document.querySelector('.chat-late-workflow-outcome').textContent).toContain(
            'completed after the original response'
        );
    });

    test.each([
        ['failed', 'failed after the original response'],
        ['cancelled', 'was cancelled after the original response']
    ])('renders a durable %s workflow outcome honestly', (terminalStatus, expectedLead) => {
        __testOnly_setDisplayedHistorySession('session-1');
        __testOnly_applyConversationSituationPayload(situationPayload({
            conversation_observations: [
                {
                    observation_id: `late-workflow-observation-${terminalStatus}`,
                    kind: 'durable_workflow_terminal',
                    observed_at_utc: '2026-07-29T09:13:00Z',
                    request_id: `request-late-workflow-${terminalStatus}`,
                    capability_name: 'Represent a person',
                    workflow_id: '#V#person_representation_workflow',
                    instance_id: `instance-late-workflow-${terminalStatus}`,
                    terminal_status: terminalStatus,
                    effect_status: terminalStatus,
                    domain_postcondition_status: 'not_established_by_workflow_terminal'
                }
            ],
            conversation_observation_state: {
                retained_count: 1,
                total_count: 1,
                omitted_count: 0,
                retention_limit: 12
            }
        }), 'session-1');

        const card = document.querySelector('.chat-late-workflow-outcome');
        expect(card).not.toBeNull();
        expect(card.textContent).toContain(expectedLead);
        expect(card.textContent).toContain(
            'does not by itself prove every requested knowledge change'
        );
    });

    test('a transient terminal observation refresh failure remains retryable', async () => {
        const latePayload = situationPayload({
            conversation_observations: [
                {
                    observation_id: 'late-workflow-observation-retry',
                    kind: 'durable_workflow_terminal',
                    observed_at_utc: '2026-07-29T09:14:00Z',
                    request_id: 'request-late-workflow-retry',
                    workflow_id: '#V#person_representation_workflow',
                    instance_id: 'instance-late-workflow-retry',
                    terminal_status: 'completed',
                    effect_status: 'succeeded',
                    domain_postcondition_status: 'not_established_by_workflow_terminal'
                }
            ],
            conversation_observation_state: {
                retained_count: 1,
                total_count: 1,
                omitted_count: 0,
                retention_limit: 12
            }
        });
        __testOnly_setDisplayedHistorySession('session-1');
        setLlmDebugDataForTurn('history-assistant-late-retry', {
            request_id: 'request-late-workflow-retry'
        });
        let historyReads = 0;
        global.fetch = jest.fn((url) => {
            if (typeof url === 'string' && url.startsWith('/von/api/session/context')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        user_id: '#V#user',
                        organisation_id: '#V#org',
                        namespace: '#V#user@org'
                    })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/history?')) {
                historyReads += 1;
                if (historyReads === 1) {
                    return Promise.reject(new Error('transient history failure'));
                }
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    json: async () => latePayload
                });
            }
            return Promise.resolve({ ok: true, json: async () => ({}) });
        });
        const terminalEvent = {
            instance_id: 'instance-late-workflow-retry',
            workflow_id: '#V#person_representation_workflow',
            status: 'completed',
            source_event_type: 'conversation_turn',
            source_event_id: 'request-late-workflow-retry'
        };

        __testOnly_applyWorkflowStatusUpdate(terminalEvent);
        await new Promise(resolve => setTimeout(resolve, 0));
        await new Promise(resolve => setTimeout(resolve, 0));
        __testOnly_applyWorkflowStatusUpdate(terminalEvent);
        await new Promise(resolve => setTimeout(resolve, 0));
        await new Promise(resolve => setTimeout(resolve, 0));

        expect(historyReads).toBe(2);
        expect(document.querySelectorAll('.chat-late-workflow-outcome')).toHaveLength(1);
    });

    test('a canonical history read replaces the carrier after a reset lowers its revision and total', async () => {
        __testOnly_applyConversationSituationPayload(situationPayload(), 'session-1');
        const resetPayload = situationPayload({
            conversation_situation: {
                text: null,
                revision: 1,
                source: 'conversation_reset',
                updated_by: '#V#user',
                updated_at: '2026-07-29T09:10:00+00:00',
                source_request_id: 'request-reset-1'
            },
            conversation_observations: [],
            conversation_observation_state: {
                retained_count: 0,
                total_count: 0,
                omitted_count: 0,
                retention_limit: 12
            }
        });
        global.fetch = jest.fn((url) => {
            if (typeof url === 'string' && url.startsWith('/von/api/session/context')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        user_id: '#V#user',
                        organisation_id: '#V#org',
                        namespace: '#V#user@org'
                    })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/history?')) {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    json: async () => resetPayload
                });
            }
            return Promise.resolve({ ok: true, json: async () => ({}) });
        });

        const loaded = await __testOnly_loadChatHistory({ segments: 1 });
        const exported = __testOnly_buildConversationSituationExportPayload('session-1');
        const body = document.getElementById('conversationSituationBody');

        expect(loaded).toBe(true);
        expect(exported.availability).toBe('ready');
        expect(exported.conversation_situation.text).toBeNull();
        expect(exported.conversation_situation.revision).toBe(1);
        expect(exported.conversation_situation.source).toBe('conversation_reset');
        expect(exported.conversation_observation_state.total_count).toBe(0);
        expect(exported.conversation_observations).toEqual([]);
        expect(body.textContent).toContain('the prior description was cleared');
        expect(body.textContent).toContain('No exact observations are currently retained.');
        expect(body.textContent).not.toContain('represent_paper');
        expect(body.getAttribute('aria-busy')).toBe('false');
    });

    test('a late pre-reset generate payload cannot repopulate a canonical reset', () => {
        __testOnly_applyConversationSituationPayload(situationPayload({
            conversation_situation: {
                text: null,
                revision: 4,
                source: 'conversation_reset',
                updated_by: '#V#user',
                updated_at: '2026-07-29T09:10:00+00:00',
                source_request_id: 'request-reset-4'
            },
            conversation_observations: [],
            conversation_observation_state: {
                retained_count: 0,
                total_count: 0,
                omitted_count: 0,
                retention_limit: 12
            }
        }), 'session-1', { authoritativeSnapshot: true });

        __testOnly_applyConversationSituationPayload(situationPayload({
            conversation_situation: {
                text: 'The pre-reset situation.',
                revision: 3,
                source: 'adaptive_turn',
                updated_by: '#V#user',
                updated_at: '2026-07-29T09:09:00+00:00',
                source_request_id: 'request-situation-3'
            },
            conversation_observation_state: {
                retained_count: 1,
                total_count: 5,
                omitted_count: 4,
                retention_limit: 12
            }
        }), 'session-1');

        const exported = __testOnly_buildConversationSituationExportPayload('session-1');
        expect(exported.conversation_situation.text).toBeNull();
        expect(exported.conversation_situation.revision).toBe(4);
        expect(exported.conversation_situation.source).toBe('conversation_reset');
        expect(exported.conversation_observation_state.total_count).toBe(0);
        expect(exported.conversation_observations).toEqual([]);
    });

    test('a successful refresh without carrier fields exits refreshing as typed unavailable state', async () => {
        global.fetch = jest.fn((url) => {
            if (typeof url === 'string' && url.startsWith('/von/api/session/context')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        user_id: '#V#user',
                        organisation_id: '#V#org',
                        namespace: '#V#user@org'
                    })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/history?')) {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    json: async () => ({
                        history: [],
                        segments_returned: 0,
                        total_segments: 0,
                        has_more_history: false,
                        conversation_situation: null
                    })
                });
            }
            return Promise.resolve({ ok: true, json: async () => ({}) });
        });

        const refreshed = await __testOnly_refreshConversationSituation('session-1');
        const exported = __testOnly_buildConversationSituationExportPayload('session-1');
        const refreshButton = document.getElementById('conversationSituationRefreshBtn');
        const body = document.getElementById('conversationSituationBody');

        expect(refreshed).toBe(false);
        expect(exported.availability).toBe('unavailable');
        expect(refreshButton.disabled).toBe(false);
        expect(body.getAttribute('aria-busy')).toBe('false');
        expect(body.textContent).toContain('did not return conversation situation state');
        expect(document.getElementById('conversationSituationStatus').textContent).toBe(
            'The server did not return conversation situation state; try refreshing again.'
        );
    });

    test('refreshes only the bounded carrier projection and copies the exact cached state', async () => {
        __testOnly_applyConversationSituationPayload(situationPayload({
            conversation_situation: {
                text: 'A superseded local snapshot.',
                revision: 8,
                source: 'adaptive_turn',
                updated_by: '#V#user',
                updated_at: '2026-07-29T09:04:00+00:00'
            },
            conversation_observation_state: {
                retained_count: 1,
                total_count: 8,
                omitted_count: 7,
                retention_limit: 12
            }
        }), 'session-1');
        const updatedPayload = situationPayload({
            conversation_situation: {
                text: 'The refreshed shared situation.',
                revision: 4,
                source: 'adaptive_turn',
                updated_by: '#V#user',
                updated_at: '2026-07-29T09:05:00+00:00',
                source_request_id: 'request-situation-4'
            }
        });
        global.fetch = jest.fn((url) => {
            if (typeof url === 'string' && url.startsWith('/von/api/session/context')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        user_id: '#V#user',
                        organisation_id: '#V#org',
                        namespace: '#V#user@org'
                    })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/history?')) {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    json: async () => updatedPayload
                });
            }
            return Promise.resolve({ ok: true, json: async () => ({}) });
        });

        const refreshed = await __testOnly_refreshConversationSituation('session-1');
        const historyUrl = global.fetch.mock.calls
            .map(([url]) => url)
            .find(url => typeof url === 'string' && url.startsWith('/von/history?'));
        const exported = __testOnly_buildConversationSituationExportPayload('session-1');

        expect(refreshed).toBe(true);
        expect(historyUrl).toContain('segment_size=1');
        expect(historyUrl).toContain('tail_limit=1');
        expect(historyUrl).toContain('include_debug=0');
        expect(exported.schema_version).toBe('conversation_situation_export.v1');
        expect(exported.conversation_situation.text).toBe('The refreshed shared situation.');
        expect(exported.conversation_situation.revision).toBe(4);
        expect(exported.conversation_observation_state.total_count).toBe(4);
        expect(exported.conversation_observation_state.omitted_count).toBe(3);
        expect(document.getElementById('conversationSituationStatus').textContent).toBe(
            'Conversation situation refreshed.'
        );
        expect(document.getElementById('conversationSituationStatus').textContent).not.toContain(
            'The refreshed shared situation.'
        );
    });
});

describe('loadChatHistory degraded handling', () => {
    beforeEach(() => {
        const { getUserContext, postJson } = require('../apiService.js');
        getUserContext.mockReturnValue({
            user_id: '#V#user',
            org_id: '#V#org',
            language: 'en-NZ',
            gmail_profile: null
        });
        postJson.mockResolvedValue({ status: 'updated' });
        document.body.innerHTML = `
            <div id="scrollableField"><div class="message-container">Kept content</div></div>
            <div id="historyBanner" class="history-banner hidden">
                <span id="historyBannerText"></span>
                <button id="loadOlderHistoryBtn" type="button"></button>
            </div>
            <div id="chat-history-length"></div>
        `;
        __testOnly_resetHistoryUiState();
        __testOnly_setActiveChatSession('session-1', 'Session 1');
    });

    afterEach(() => {
        delete global.fetch;
        __testOnly_resetHistoryUiState();
        __testOnly_setActiveChatSession(null, null);
    });

    test('connection recovery retries failed reads for the same conversation without altering the draft or sending', async () => {
        document.body.insertAdjacentHTML('beforeend', '<textarea id="promptInput">Keep this unsent text</textarea><div id="chatSessionTabs"></div>');
        let available = false;
        global.fetch = jest.fn(async (url) => {
            if (!available) throw new TypeError('Failed to fetch');
            if (url.startsWith('/von/history/sessions')) return { ok: true, json: async () => ({
                sessions: [{ session_id: 'session-1', session_name: 'Session 1', message_count: 1 }],
                active_session_id: 'session-1'
            }) };
            if (url.startsWith('/von/history?')) return { ok: true, json: async () => ({
                history: [{ role: 'user', content: 'Recovered conversation' }],
                segments_returned: 1, total_segments: 1
            }) };
            return { ok: true, json: async () => ({}) };
        });
        expect(await __testOnly_loadChatHistory()).toBe(false);
        available = true;
        await retryConversationReadsAfterConnectionRecovery();
        expect(document.getElementById('scrollableField').textContent).toContain('Recovered conversation');
        expect(document.getElementById('promptInput').value).toBe('Keep this unsent text');
        expect(fetch.mock.calls.some(([url]) => url.startsWith('/von/history/sessions'))).toBe(true);
        const historyReads = fetch.mock.calls.filter(([url]) => url.startsWith('/von/history?'));
        expect(historyReads).toHaveLength(2);
        expect(historyReads.every(([url]) => new URL(url, 'http://localhost').searchParams.get('session_id') === 'session-1')).toBe(true);
        expect(fetch.mock.calls.every(([, options]) => !options?.method || options.method === 'GET')).toBe(true);
        // Repeated successful health checks must not replace a successfully loaded transcript.
        await retryConversationReadsAfterConnectionRecovery();
        expect(fetch.mock.calls.filter(([url]) => url.startsWith('/von/history?'))).toHaveLength(2);
    });

    test.each([401, 403, 404])('a %i response clears the previously visible transcript', async (status) => {
        __testOnly_setDisplayedHistorySession('session-1');
        global.fetch = jest.fn(async (url) => String(url).startsWith('/von/history?')
            ? { ok: false, status, json: async () => ({ error: 'Unavailable' }) }
            : { ok: true, json: async () => ({}) });
        expect(await __testOnly_loadChatHistory({ segments: 1 })).toBe(false);
        expect(document.getElementById('scrollableField').textContent).not.toContain('Kept content');
    });

    test('preserves rendered history and surfaces a banner when the backend reports degraded history', async () => {
        __testOnly_setDisplayedHistorySession('session-1');
        global.fetch = jest.fn((url) => {
            if (typeof url === 'string' && url.startsWith('/von/api/session/context')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        user_id: '#V#user',
                        organisation_id: '#V#org',
                        namespace: '#V#user@org'
                    })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/history?')) {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    json: async () => ({
                        history: [],
                        segments_returned: 0,
                        total_segments: 0,
                        has_more_history: false,
                        degraded: true,
                        retryable: true,
                        error: 'Chat history temporarily unavailable; please retry.',
                        history_unavailable_reason: 'transient_chat_history_error',
                        detail: 'read circuit open'
                    })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/history/length')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        history_length: 4,
                        session_count: 1,
                        authenticated: true
                    })
                });
            }
            return Promise.resolve({ ok: true, json: async () => ({}) });
        });

        const loaded = await __testOnly_loadChatHistory({ segments: 1 });

        expect(loaded).toBe(false);
        expect(document.getElementById('scrollableField').textContent).toContain('Kept content');
        expect(document.getElementById('historyBanner').classList.contains('hidden')).toBe(false);
        expect(document.getElementById('historyBannerText').textContent).toContain(
            'storage is temporarily unavailable'
        );
    });

    test('treats genuinely empty history as a successful empty load', async () => {
        __testOnly_setDisplayedHistorySession('session-1');
        global.fetch = jest.fn((url) => {
            if (typeof url === 'string' && url.startsWith('/von/api/session/context')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        user_id: '#V#user',
                        organisation_id: '#V#org',
                        namespace: '#V#user@org'
                    })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/history?')) {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    json: async () => ({
                        history: [],
                        segments_returned: 0,
                        total_segments: 0,
                        has_more_history: false
                    })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/history/length')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        history_length: 0,
                        session_count: 1,
                        authenticated: true
                    })
                });
            }
            return Promise.resolve({ ok: true, json: async () => ({}) });
        });

        const loaded = await __testOnly_loadChatHistory({ segments: 1 });

        expect(loaded).toBe(true);
        expect(document.getElementById('scrollableField').textContent).not.toContain('Kept content');
        expect(document.getElementById('historyBanner').classList.contains('hidden')).toBe(true);
    });

    test('renders retained thinking card for history turns with embedded diagnostics', async () => {
        __testOnly_setDisplayedHistorySession('session-1');
        global.fetch = jest.fn((url) => {
            if (typeof url === 'string' && url.startsWith('/von/api/session/context')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        user_id: '#V#user',
                        organisation_id: '#V#org',
                        namespace: '#V#user@org'
                    })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/history?')) {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    json: async () => ({
                        history: [
                            {
                                role: 'assistant',
                                content: 'Done',
                                timestamp: '2026-06-02T14:13:00Z',
                                history_location: {
                                    session_id: 'session-1',
                                    history_index: 4
                                },
                                llm_debug_data: {
                                    timestamp: '2026-06-02T14:13:00Z',
                                    turn_execution_diagnostics: {
                                        request_id: 'request-history-card',
                                        latest_progress: {
                                            status: 'completed',
                                            phase_label: 'Complete',
                                            result_summary: 'Tool call finished'
                                        },
                                        workflow_stage_path: {
                                            path: [
                                                {
                                                    stage_id: 'selected_workflow_execution',
                                                    stage_label: 'Selected workflow execution'
                                                }
                                            ]
                                        },
                                        stage_diagnostics: [
                                            {
                                                stage_id: 'selected_workflow_execution',
                                                status: 'success',
                                                tool: 'get_text_relations_summary',
                                                result_summary: 'Loaded relations'
                                            }
                                        ]
                                    }
                                }
                            }
                        ],
                        segments_returned: 1,
                        total_segments: 1,
                        has_more_history: false
                    })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/history/length')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        history_length: 1,
                        session_count: 1,
                        authenticated: true
                    })
                });
            }
            return Promise.resolve({ ok: true, json: async () => ({}) });
        });

        const loaded = await __testOnly_loadChatHistory({ segments: 1 });

        expect(loaded).toBe(true);
        const card = document.querySelector('.thinking-card-inline-slot .thinking-card-wrapper');
        expect(card).not.toBeNull();
        expect(card.querySelector('[data-thinking-role="status"]').textContent).toBe('Complete');
        expect(card.textContent).toContain('Tool call finished');
        expect(card.textContent).toContain('Selected workflow execution');
        expect(card.textContent).toContain('Every LLM interaction');
        expect(card.textContent).toContain('View full LLM call log');
    });

    test('shows loadable thinking placeholder for locator-only turns without eager debug fetch', async () => {
        __testOnly_setDisplayedHistorySession('session-1');
        Object.assign(navigator, {
            clipboard: { writeText: jest.fn().mockResolvedValue(undefined) }
        });
        global.fetch = jest.fn((url) => {
            if (typeof url === 'string' && url.startsWith('/von/api/session/context')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        user_id: '#V#user',
                        organisation_id: '#V#org',
                        namespace: '#V#user@org'
                    })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/history?')) {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    json: async () => ({
                        history: [
                            {
                                role: 'assistant',
                                content: 'Done',
                                timestamp: '2026-06-02T14:13:00Z',
                                llm_execution_summary: {
                                    schema_version: 'history_llm_execution_summary.v1',
                                    model: 'gpt-5.6-luna',
                                    llm_interaction: {
                                        requested_model: 'gpt-5.6-luna',
                                        calls: [
                                            {
                                                model: 'gpt-5.6-luna',
                                                provider: 'openai',
                                                transport: {
                                                    credential_source: 'primary',
                                                    credential_failover_used: false
                                                }
                                            }
                                        ]
                                    }
                                },
                                history_location: {
                                    session_id: 'session-1',
                                    history_index: 4
                                }
                            }
                        ],
                        segments_returned: 1,
                        total_segments: 1,
                        has_more_history: false
                    })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/history/debug?')) {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    json: async () => ({
                        success: true,
                        llm_debug_data: {
                            timestamp: '2026-06-02T14:13:00Z',
                            turn_execution_diagnostics: {
                                request_id: 'request-history-on-demand-card',
                                latest_progress: {
                                    status: 'heartbeat',
                                    phase: 'response_finalising',
                                    phase_label: 'Finalising response',
                                    result_summary: 'Stale pre-persistence activity',
                                    current_activity: 'assembling the final response payload; persisting chat history',
                                    liveness_state: 'active'
                                },
                                workflow_stage_path: {
                                    path: [
                                        {
                                            stage_id: 'selected_workflow_execution',
                                            stage_label: 'Selected workflow execution'
                                        }
                                    ]
                                },
                                stage_diagnostics: [
                                    {
                                        stage_id: 'selected_workflow_execution',
                                        status: 'success',
                                        tool: 'find_relations_with_argument'
                                    }
                                ],
                                critic_verdict: {
                                    verdict: 'follow_up_required',
                                    assessment_summary: 'The completed answer still has critic caveats.',
                                    recommendations: ['Review the unsupported claim before relying on the answer.'],
                                    evidence_payload: {
                                        answer_consistency_blocker: {
                                            failure_code: 'unsupported_claims_warning',
                                            status_reason: 'Unsupported claim remains.'
                                        }
                                    }
                                }
                            }
                        }
                    })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/history/length')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        history_length: 1,
                        session_count: 1,
                        authenticated: true
                    })
                });
            }
            return Promise.resolve({ ok: true, json: async () => ({}) });
        });

        await __testOnly_loadChatHistory({ segments: 1 });

        expect(__testOnly_getLatestLlmExecutionTelemetry()).toEqual(
            expect.objectContaining({
                credential_source: 'primary',
                credential_failover_used: false,
                actual_model: 'gpt-5.6-luna'
            })
        );
        const eagerDebugFetches = global.fetch.mock.calls.filter(
            ([url]) => typeof url === 'string' && url.startsWith('/von/history/debug?')
        );
        expect(eagerDebugFetches).toHaveLength(0);

        const placeholder = document.querySelector('.thinking-card-history-placeholder');
        expect(placeholder).not.toBeNull();
        expect(placeholder.textContent).toContain('Thinking available, load details');
        expect(document.querySelector('.thinking-card-inline-slot .thinking-card-wrapper')).toBeNull();

        document.querySelector('.thinking-card-history-load-button').dispatchEvent(
            new MouseEvent('click', { bubbles: true, shiftKey: true })
        );
        await Promise.resolve();
        await Promise.resolve();

        const card = document.querySelector('.thinking-card-inline-slot .thinking-card-wrapper');
        expect(card).not.toBeNull();
        expect(card.querySelector('[data-thinking-role="status"]').textContent).toBe('Complete');
        expect(card.textContent).not.toContain('Finalising response');
        expect(card.textContent).not.toContain('persisting chat history');
        expect(card.textContent).toContain('Loaded from Conversation history');
        expect(card.textContent).toContain('Selected workflow execution');
        expect(card.textContent).toContain('Every LLM interaction');
        const criticButton = card.querySelector('[data-thinking-role="critic"]');
        expect(criticButton).not.toBeNull();
        expect(criticButton.getAttribute('aria-hidden')).toBe('false');
        criticButton.click();
        expect(card.textContent).toContain('Critic review');
        expect(card.textContent).toContain('follow_up_required');
        expect(card.textContent).toContain('unsupported_claims_warning');
    });

    test('renders unavailable thinking state when lazy history debug is not stored', async () => {
        __testOnly_setDisplayedHistorySession('session-1');
        global.fetch = jest.fn((url) => {
            if (typeof url === 'string' && url.startsWith('/von/api/session/context')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        user_id: '#V#user',
                        organisation_id: '#V#org',
                        namespace: '#V#user@org'
                    })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/history?')) {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    json: async () => ({
                        history: [
                            {
                                role: 'assistant',
                                content: 'Done',
                                timestamp: '2026-06-02T14:13:00Z',
                                history_location: {
                                    session_id: 'session-1',
                                    history_index: 4
                                }
                            }
                        ],
                        segments_returned: 1,
                        total_segments: 1,
                        has_more_history: false
                    })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/history/debug?')) {
                return Promise.resolve({
                    ok: false,
                    status: 404,
                    json: async () => ({
                        success: false,
                        error: 'debug_not_available'
                    })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/history/length')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        history_length: 1,
                        session_count: 1,
                        authenticated: true
                    })
                });
            }
            return Promise.resolve({ ok: true, json: async () => ({}) });
        });

        await __testOnly_loadChatHistory({ segments: 1 });
        document.querySelector('.thinking-card-history-load-button').dispatchEvent(
            new MouseEvent('click', { bubbles: true })
        );
        await Promise.resolve();
        await Promise.resolve();

        const slot = document.querySelector('.thinking-card-inline-slot');
        expect(slot.textContent).toContain('Thinking details not stored for this turn');
        expect(slot.querySelector('.thinking-card-history-placeholder.is-unavailable')).not.toBeNull();
        expect(slot.querySelector('.thinking-card-wrapper')).toBeNull();
    });

    test('shares in-flight history debug hydration between placeholder and debug button clicks', async () => {
        __testOnly_setDisplayedHistorySession('session-1');
        let resolveDebugFetch;
        const debugFetchPromise = new Promise((resolve) => {
            resolveDebugFetch = resolve;
        });
        global.fetch = jest.fn((url) => {
            if (typeof url === 'string' && url.startsWith('/von/api/session/context')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        user_id: '#V#user',
                        organisation_id: '#V#org',
                        namespace: '#V#user@org'
                    })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/history?')) {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    json: async () => ({
                        history: [
                            {
                                role: 'assistant',
                                content: 'Done',
                                timestamp: '2026-06-02T14:13:00Z',
                                history_location: {
                                    session_id: 'session-1',
                                    history_index: 4
                                }
                            }
                        ],
                        segments_returned: 1,
                        total_segments: 1,
                        has_more_history: false
                    })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/history/debug?')) {
                return debugFetchPromise;
            }
            if (typeof url === 'string' && url.startsWith('/von/history/length')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        history_length: 1,
                        session_count: 1,
                        authenticated: true
                    })
                });
            }
            return Promise.resolve({ ok: true, json: async () => ({}) });
        });

        await __testOnly_loadChatHistory({ segments: 1 });
        const button = document.querySelector('.thinking-card-history-load-button');
        button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        document.querySelector('.llm-debug-button').dispatchEvent(
            new MouseEvent('click', { bubbles: true, shiftKey: true })
        );
        await Promise.resolve();

        expect(global.fetch.mock.calls.filter(
            ([url]) => typeof url === 'string' && url.startsWith('/von/history/debug?')
        )).toHaveLength(1);

        resolveDebugFetch({
            ok: true,
            status: 200,
            json: async () => ({
                success: true,
                llm_debug_data: {
                    timestamp: '2026-06-02T14:13:00Z',
                    turn_execution_diagnostics: {
                        request_id: 'request-history-duplicate-click',
                        latest_progress: {
                            status: 'completed',
                            phase_label: 'Complete',
                            result_summary: 'Shared fetch loaded'
                        },
                        workflow_stage_path: {
                            path: [
                                {
                                    stage_id: 'selected_workflow_execution',
                                    stage_label: 'Selected workflow execution'
                                }
                            ]
                        }
                    }
                }
            })
        });
        await Promise.resolve();
        await Promise.resolve();

        const card = document.querySelector('.thinking-card-inline-slot .thinking-card-wrapper');
        expect(card).not.toBeNull();
        expect(card.textContent).toContain('Selected workflow execution');
    });
});

describe('thinking liveness presentation', () => {
    test('renders active state with stage details', () => {
        const presentation = __testOnly_buildThinkingProgressPresentation({
            phase: 'tool_execute',
            phase_label: 'Executing tools',
            tool: 'search_knowledge_base',
            liveness_state: 'active',
            idle_ms: 1200
        });

        expect(presentation.livenessState).toBe('active');
        expect(presentation.livenessLabel).toBe('Active');
        expect(presentation.stageText).toContain('Executing tools');
        expect(presentation.stageText).toContain('search_knowledge_base');
        expect(presentation.lastActivityText).toContain('Last activity');
    });

    test('renders stalled state badge and text', () => {
        const presentation = __testOnly_buildThinkingProgressPresentation({
            stage: 'tool_execute',
            stage_label: 'Executing tools',
            subtask: 'mcp__atlassian__search',
            liveness_state: 'stalled',
            activity_idle_ms: 62000
        });

        expect(presentation.livenessState).toBe('stalled');
        expect(presentation.livenessLabel).toBe('Stalled');
        expect(presentation.stageText.startsWith('Stalled:')).toBe(true);
        expect(presentation.lastActivityText).toContain('Last activity');
    });

    test('formats ETA metadata from progress payload', () => {
        expect(__testOnly_formatThinkingEtaText({ eta_ms: 4500 })).toBe('ETA ~5s');
        expect(__testOnly_formatThinkingEtaText({ eta_seconds: 2 })).toBe('ETA ~2s');
        expect(__testOnly_formatThinkingEtaText({ eta_ms: 250 })).toBe('ETA <1s');
        expect(__testOnly_formatThinkingEtaText({})).toBeNull();
    });

    test('treats terminal status as authoritative over active liveness', () => {
        const presentation = __testOnly_buildThinkingProgressPresentation({
            status: 'pending',
            orchestrator_status: 'completed',
            liveness_state: 'active',
            stage: 'response_finalising',
            idle_ms: 1800
        });

        expect(presentation.livenessState).toBe('completed');
        expect(presentation.livenessLabel).toBe('Complete');
        expect(presentation.stageText).toBe('Complete');
        expect(presentation.lastActivityText).toContain('Last activity');
    });

    test('renders follow-up-required as a distinct terminal state', () => {
        const presentation = __testOnly_buildThinkingProgressPresentation({
            status: 'pending',
            orchestrator_status: 'follow_up_required',
            liveness_state: 'active',
            stage: 'response_finalising',
            idle_ms: 900
        });

        expect(presentation.livenessState).toBe('follow_up_required');
        expect(presentation.livenessLabel).toBe('Follow-up required');
        expect(presentation.stageText).toBe('Follow-up required');
        expect(presentation.lastActivityText).toContain('Last activity');
    });

    test('surfaces workflow candidates when no direct routing match is available', () => {
        const presentation = __testOnly_buildThinkingProgressPresentation(
            {
                stage: 'workflow_discovery_complete',
                phase_label: 'Evaluating workflow applicability',
                workflow_discovery: {
                    match_count: 0,
                    candidate_count: 1,
                    candidates: [
                        {
                            concept_id: '#V#scholarly_paper_representation_workflow',
                            name: 'Scholarly paper representation workflow'
                        }
                    ]
                }
            }
        );

        expect(presentation.stageText).toContain('Evaluating workflow applicability');
        expect(presentation.stageText).toContain(
            'Candidate found: Scholarly paper representation workflow (#V#scholarly_paper_representation_workflow)'
        );
    });

    test('explains selector routing when dispatch follows a no-match discovery result', () => {
        const presentation = __testOnly_buildThinkingProgressPresentation({
            stage: 'workflow_dispatch',
            phase_label: 'Selecting workflow',
            workflow_discovery: {
                match_count: 0,
                candidate_count: 0
            },
            selected_workflow_id: '#V#tool_calling_workflow',
            selected_workflow_name: 'Tool calling workflow',
            workflow_selector_verdict: 'tool_seeking',
            workflow_selector_source: 'selector'
        });

        expect(presentation.stageText).toContain('Selecting workflow');
        expect(presentation.stageText).toContain(
            'No direct workflow match found; routed via selector to Tool calling workflow (#V#tool_calling_workflow)'
        );
        expect(presentation.stageText).toContain('Tool seeking');
    });

    test('preserves selected workflow context in terminal thinking text', () => {
        const presentation = __testOnly_buildThinkingProgressPresentation({
            status: 'completed',
            stage: 'completed',
            workflow_discovery: {
                match_count: 0,
                candidate_count: 0
            },
            selected_workflow_id: '#V#tool_calling_workflow',
            selected_workflow_name: 'Tool calling workflow',
            workflow_selector_verdict: 'tool_seeking',
            workflow_selector_source: 'selector'
        });

        expect(presentation.livenessLabel).toBe('Complete');
        expect(presentation.stageText).toContain('Complete:');
        expect(presentation.stageText).toContain(
            'No direct workflow match found; routed via selector to Tool calling workflow (#V#tool_calling_workflow)'
        );
    });

    test('prefixes the current goal when teleological progress is available', () => {
        const presentation = __testOnly_buildThinkingProgressPresentation({
            stage: 'workflow_discovery',
            phase_label: 'Searching for workflows',
            goal_label: 'Fully represent the paper #V#uploaded_file_copy_123'
        });

        expect(presentation.stageText).toContain(
            'Goal: Fully represent the paper #V#uploaded_file_copy_123'
        );
        expect(presentation.stageText).toContain('Searching for workflows');
    });

    test('distinguishes a user request from an intermediate active step', () => {
        const presentation = __testOnly_buildThinkingProgressPresentation(
            {
                stage: 'context_build',
                phase_label: 'Building context',
                goal_label: 'Represent https://arxiv.org/abs/2511.18958'
            },
            {
                promptRaw: 'Summarise that paper'
            }
        );

        expect(presentation.stageText).toContain('Request: Summarise that paper');
        expect(presentation.stageText).toContain('Step: Represent https://arxiv.org/abs/2511.18958');
        expect(presentation.stageText).toContain('Building context');
    });
});

describe('thinking card display state reducer', () => {
    test('keeps card expanded during non-terminal progress updates', () => {
        let state = __testOnly_reduceThinkingCardDisplayState(null, { type: 'reset_for_active' });
        state = __testOnly_reduceThinkingCardDisplayState(state, {
            type: 'manual_set',
            expanded: false
        });

        state = __testOnly_reduceThinkingCardDisplayState(state, {
            type: 'progress_update',
            progress: { status: 'pending' }
        });

        expect(state.expanded).toBe(true);
        expect(state.autoFurlApplied).toBe(false);
    });

    test('auto-furls once on first terminal progress update', () => {
        let state = __testOnly_reduceThinkingCardDisplayState(null, { type: 'reset_for_active' });
        expect(state.expanded).toBe(true);
        expect(state.autoFurlApplied).toBe(false);

        state = __testOnly_reduceThinkingCardDisplayState(state, {
            type: 'progress_update',
            progress: { status: 'completed' }
        });
        expect(state.expanded).toBe(false);
        expect(state.autoFurlApplied).toBe(true);
    });

    test('manual reopen after terminal state is preserved', () => {
        let state = __testOnly_reduceThinkingCardDisplayState(null, { type: 'reset_for_active' });
        state = __testOnly_reduceThinkingCardDisplayState(state, {
            type: 'progress_update',
            progress: { status: 'error' }
        });
        expect(state.expanded).toBe(false);

        state = __testOnly_reduceThinkingCardDisplayState(state, {
            type: 'manual_set',
            expanded: true
        });
        expect(state.expanded).toBe(true);

        state = __testOnly_reduceThinkingCardDisplayState(state, {
            type: 'progress_update',
            progress: { status: 'completed' }
        });
        expect(state.expanded).toBe(true);
        expect(state.autoFurlApplied).toBe(true);
    });

    test('treats orchestrator terminal status as terminal progress update', () => {
        let state = __testOnly_reduceThinkingCardDisplayState(null, { type: 'reset_for_active' });
        state = __testOnly_reduceThinkingCardDisplayState(state, {
            type: 'progress_update',
            progress: {
                status: 'pending',
                orchestrator_status: 'completed',
                liveness_state: 'active'
            }
        });

        expect(state.expanded).toBe(false);
        expect(state.autoFurlApplied).toBe(true);
    });

    test('treats follow-up-required as a terminal progress update', () => {
        let state = __testOnly_reduceThinkingCardDisplayState(null, { type: 'reset_for_active' });
        state = __testOnly_reduceThinkingCardDisplayState(state, {
            type: 'progress_update',
            progress: {
                status: 'follow_up_required',
                liveness_state: 'active'
            }
        });

        expect(state.expanded).toBe(false);
        expect(state.autoFurlApplied).toBe(true);
    });
});

describe('thinking progress recency guards', () => {
    test('rejects stale progress updates with lower sequence numbers', () => {
        expect(__testOnly_shouldAcceptThinkingProgressUpdate(
            {
                status: 'completed',
                sequence_no: 7,
                updated_at_epoch: 1007,
                elapsed_ms: 7000
            },
            {
                status: 'follow_up_required',
                sequence_no: 6,
                updated_at_epoch: 1006,
                elapsed_ms: 6000
            }
        )).toBe(false);
    });

    test('rejects unordered waiting fallbacks once ordered progress exists', () => {
        expect(__testOnly_shouldAcceptThinkingProgressUpdate(
            {
                status: 'completed',
                sequence_no: 3,
                updated_at_epoch: 1003,
                elapsed_ms: 3000
            },
            {
                status: 'pending',
                phase_label: 'Awaiting visible progress',
                result_summary: 'Progress visibility has not caught up yet.'
            }
        )).toBe(false);
    });

    test('accepts newer progress updates with higher sequence numbers', () => {
        expect(__testOnly_shouldAcceptThinkingProgressUpdate(
            {
                status: 'follow_up_required',
                sequence_no: 6,
                updated_at_epoch: 1006,
                elapsed_ms: 6000
            },
            {
                status: 'completed',
                sequence_no: 7,
                updated_at_epoch: 1007,
                elapsed_ms: 7000
            }
        )).toBe(true);
    });
});

describe('thinking activity history normalisation', () => {
    test('captures non-tool orchestration and workflow activity rows', () => {
        const rows = __testOnly_normaliseThinkingActivityHistory([
            {
                sequence_no: 1,
                status: 'phase_transition',
                stage: 'context_build',
                stage_label: 'Building context'
            },
            {
                sequence_no: 2,
                status: 'workflow_discovery',
                stage: 'workflow_discovery'
            },
            {
                sequence_no: 3,
                status: 'workflow_discovery_complete',
                stage: 'workflow_discovery_complete'
            },
            {
                sequence_no: 4,
                status: 'orchestrator_start',
                stage: 'tool_plan'
            },
            {
                sequence_no: 5,
                status: 'llm_call_start',
                stage: 'tool_plan',
                model: 'gpt-test'
            },
            {
                sequence_no: 6,
                status: 'tool_call_start',
                stage: 'tool_execute',
                tool: 'fetch_concept'
            },
            {
                sequence_no: 7,
                status: 'tool_failed',
                stage: 'tool_execute',
                tool: 'fetch_concept',
                error: 'Timeout while fetching'
            },
            {
                sequence_no: 8,
                status: 'completed',
                stage: 'completed',
                result_summary: 'Response generated'
            }
        ]);

        expect(rows.map((row) => row.label)).toEqual(expect.arrayContaining([
            'Building context',
            'Workflow discovery',
            'Workflow dispatch',
            'Starting LLM call',
            'Tool call: fetch_concept',
            'Tool call failed: fetch_concept',
            'Turn completed'
        ]));
        const failureRow = rows.find((row) => row.label === 'Tool call failed: fetch_concept');
        expect(failureRow?.state).toBe('failure');
    });

    test('groups contiguous low-level updates', () => {
        const rows = __testOnly_normaliseThinkingActivityHistory([
            {
                sequence_no: 1,
                status: 'llm_call_chunk',
                event_kind: 'llm_call_chunk',
                stage: 'tool_plan',
                model: 'gpt-test'
            },
            {
                sequence_no: 2,
                status: 'llm_call_chunk',
                event_kind: 'llm_call_chunk',
                stage: 'tool_plan',
                model: 'gpt-test'
            },
            {
                sequence_no: 3,
                status: 'heartbeat',
                event_kind: 'heartbeat',
                stage: 'tool_plan'
            }
        ]);

        expect(rows).toHaveLength(2);
        expect(rows[0].label).toBe('Streaming LLM output');
        expect(rows[0].groupCount).toBe(2);
        expect(rows[0].isLowLevel).toBe(true);
        expect(rows[1].label).toBe('Waiting for updates');
    });

    test('treats candidate-only workflow discovery as informative rather than a miss', () => {
        const rows = __testOnly_normaliseThinkingActivityHistory([
            {
                sequence_no: 1,
                status: 'workflow_discovery_complete',
                stage: 'workflow_discovery_complete',
                workflow_match_count: 0,
                workflow_candidate_count: 1
            }
        ]);

        expect(rows).toHaveLength(1);
        expect(rows[0].label).toBe('Workflow discovery');
        expect(rows[0].detail).toContain('Relevant workflow candidate found');
        expect(rows[0].state).toBe('success');
    });

    test('links no-match discovery and dispatch activity to the selected workflow', () => {
        const rows = __testOnly_normaliseThinkingActivityHistory([
            {
                sequence_no: 1,
                status: 'workflow_discovery_complete',
                stage: 'workflow_discovery_complete',
                workflow_match_count: 0,
                workflow_candidate_count: 0,
                selected_workflow_id: '#V#tool_calling_workflow',
                selected_workflow_name: 'Tool calling workflow',
                workflow_selector_verdict: 'tool_seeking',
                workflow_selector_source: 'selector'
            },
            {
                sequence_no: 2,
                status: 'orchestrator_start',
                stage: 'workflow_dispatch',
                workflow_match_count: 0,
                workflow_candidate_count: 0,
                selected_workflow_id: '#V#tool_calling_workflow',
                selected_workflow_name: 'Tool calling workflow',
                workflow_selector_verdict: 'tool_seeking',
                workflow_selector_source: 'selector'
            }
        ]);

        expect(rows).toHaveLength(2);
        expect(rows[0].detail).toContain(
            'No direct workflow match found; routed via selector to Tool calling workflow (#V#tool_calling_workflow)'
        );
        expect(rows[0].detail).toContain('Tool seeking');
        expect(rows[1].detail).toContain(
            'No direct workflow match found; routed via selector to Tool calling workflow (#V#tool_calling_workflow)'
        );
        expect(rows[1].detail).toContain('Tool seeking');
    });

    test('uses teleological selector labels for workflow-dispatch LLM calls', () => {
        const rows = __testOnly_normaliseThinkingActivityHistory([
            {
                sequence_no: 1,
                status: 'llm_call_start',
                stage: 'workflow_dispatch',
                phase_label: 'Evaluating workflow candidates',
                model: 'gpt-test'
            }
        ]);

        expect(rows).toHaveLength(1);
        expect(rows[0].label).toBe('Evaluating workflow candidates');
        expect(rows[0].detail).toContain('gpt-test');
    });

    test('prefers activity history rendering and falls back to tool history', () => {
        const activityHtml = __testOnly_renderThinkingCardBodyHTML({
            activityHistory: [{
                label: 'Starting orchestrator',
                detail: '',
                state: 'pending',
                isLowLevel: false,
                groupCount: 1
            }],
            toolUseProgressHistory: [{
                tool: 'fetch_concept',
                resultSummary: 'Fetched'
            }]
        });
        expect(activityHtml).toContain('Starting orchestrator');
        expect(activityHtml).not.toContain('fetch_concept');

        const fallbackHtml = __testOnly_renderThinkingCardBodyHTML({
            toolUseProgressHistory: [{
                tool: 'fetch_concept',
                resultSummary: 'Fetched',
                success: true
            }]
        });
        expect(fallbackHtml).toContain('fetch_concept');
        expect(fallbackHtml).toContain('Fetched');
    });

    test('keeps repeated tool disclosures independent across rerenders', () => {
        const request = {
            thinkingCardMode: 'expert',
            latestProgress: {
                status: 'completed',
                stage: 'completed',
                tool_history: [
                    {
                        tool: 'conversation_get',
                        callId: 'call_conversation_1',
                        resultSummary: 'Finished first conversation get.',
                        success: true
                    },
                    {
                        tool: 'conversation_get',
                        callId: 'call_conversation_2',
                        resultSummary: 'Finished second conversation get.',
                        success: true
                    }
                ]
            }
        };
        const container = document.createElement('div');
        const renderAndBind = () => {
            container.innerHTML = __testOnly_renderThinkingCardBodyHTML(
                request,
                { mode: 'expert' }
            );
            __testOnly_bindThinkingDiagnosticToggles(container, request);
            return [...container.querySelectorAll('details[data-thinking-diagnostic-key]')];
        };

        let rows = renderAndBind();
        expect(rows).toHaveLength(2);
        expect(rows.map((row) => row.dataset.thinkingDiagnosticKey)).toEqual([
            'tool::conversation_get::call_conversation_1',
            'tool::conversation_get::call_conversation_2'
        ]);

        rows[0].open = true;
        rows[0].dispatchEvent(new Event('toggle'));
        expect(request.expandedThinkingDiagnosticKeys).toEqual(
            new Set(['tool::conversation_get::call_conversation_1'])
        );
        expect(rows[1].open).toBe(false);

        rows = renderAndBind();
        expect(rows[0].open).toBe(true);
        expect(rows[1].open).toBe(false);

        rows[0].open = false;
        rows[0].dispatchEvent(new Event('toggle'));
        expect(request.expandedThinkingDiagnosticKeys).toEqual(new Set());
    });

    test('renders a semantic relation summary in Default thinking without raw receipts', () => {
        const resultSummary = 'Add Relationship confirmed no change was needed: '
            + 'Subject: Nathan Young Doctoral Candidature Situation; '
            + 'Relation: Has Doctoral Supervisor; Object: Robert Amor.';
        const html = __testOnly_renderThinkingCardBodyHTML({
            promptRaw: 'Re-assert the existing supervision relationship.',
            thinkingStartedAtMs: Date.now() - 1000,
            latestProgress: {
                status: 'tool_completed',
                stage: 'adaptive_research',
                result_summary: resultSummary,
                tool_history: [{
                    tool: 'add_relationship',
                    workflowTask: '',
                    batchSize: null,
                    phase: 'adaptive_research',
                    resultSummary,
                    success: true,
                    callId: 'call-semantic-relation'
                }],
                tool_call_count: 1,
                tool_success_count: 1,
                tool_failure_count: 0,
                tool_pending_count: 0
            }
        }, { mode: 'default' });

        expect(html).toContain('Nathan Young Doctoral Candidature Situation');
        expect(html).toContain('Subject:');
        expect(html).toContain('Relation:');
        expect(html).toContain('Object:');
        expect(html).toContain('Has Doctoral Supervisor');
        expect(html).toContain('Robert Amor');
        expect(html).toContain('no change was needed');
        expect(html).not.toContain('effect_');
        expect((html.match(/<div class="thinking-card-tool">/g) || [])).toHaveLength(1);
    });

    test('makes bounded discovery targets and results primary in Default thinking', () => {
        const searchOperation = {
            schema_version: 'thinking_semantic_operation.v1',
            operation_id: 'operation-search-concepts',
            lifecycle_status: 'succeeded',
            capability: {
                id: 'search_concepts',
                label: 'Search Concepts',
                kind: 'registered_tool',
                execution_method: 'search_concepts'
            },
            arguments: [],
            focus: {
                role: 'query',
                label: 'Query',
                source_argument: 'query',
                value_kind: 'text',
                value: 'University of Auckland',
                display: 'University of Auckland'
            },
            observation: {
                count: 4,
                count_label: 'concept matches',
                count_source: 'total_count',
                count_is_lower_bound: false,
                collection_source: 'results',
                items: [
                    {
                        name: 'University of Auckland',
                        identifier: '#V#university_of_auckland'
                    },
                    { name: 'University', identifier: '#V#university' }
                ]
            },
            outcome: { status: 'succeeded', success: true },
            summary: 'Search Concepts returned 4 concept matches: University of Auckland, '
                + 'University and 2 others for Query: “University of Auckland”.',
            visibility: 'conversation_scope',
            verification: {
                status: 'receipt_only',
                canonical_read_back_present: false,
                source: 'effect_receipt'
            }
        };
        const fetchOperation = {
            schema_version: 'thinking_semantic_operation.v1',
            operation_id: 'operation-fetch-concept',
            lifecycle_status: 'running',
            capability: {
                id: 'fetch_concept',
                label: 'Fetch Concept',
                kind: 'registered_tool',
                execution_method: 'fetch_concept'
            },
            arguments: [{
                role: 'subject',
                label: 'Subject',
                source_argument: 'concept_id',
                value_kind: 'concept',
                value: '#V#school_of_computer_science',
                display: 'School Of Computer Science',
                concept_id: '#V#school_of_computer_science'
            }],
            focus: {
                role: 'concept',
                label: 'Concept',
                source_argument: 'concept_id',
                value_kind: 'concept',
                value: '#V#school_of_computer_science',
                display: 'School Of Computer Science',
                concept_id: '#V#school_of_computer_science'
            },
            summary: 'Fetch Concept: Concept: School Of Computer Science (in progress).',
            visibility: 'conversation_scope',
            verification: {
                status: 'unknown',
                canonical_read_back_present: false,
                source: 'none'
            }
        };
        const createRequest = (mode) => ({
            thinkingCardMode: mode,
            latestProgress: {
                status: 'tool_call_start',
                stage: 'adaptive_research',
                tool_history: [
                    {
                        tool: 'search_concepts',
                        success: true,
                        semanticOperation: searchOperation
                    },
                    {
                        tool: 'fetch_concept',
                        success: null,
                        semanticOperation: fetchOperation
                    }
                ]
            }
        });

        const defaultHtml = __testOnly_renderThinkingCardBodyHTML(createRequest('default'));
        expect(defaultHtml).toContain('Search Concepts returned 4 concept matches');
        expect(defaultHtml).toContain('University and 2 others');
        expect(defaultHtml).toContain('School Of Computer Science');
        expect(defaultHtml).not.toContain('Tool call: search_concepts');
        expect(defaultHtml).not.toContain('Tool call: fetch_concept');
        expect(defaultHtml).not.toContain('#V#school_of_computer_science');

        const expertHtml = __testOnly_renderThinkingCardBodyHTML(createRequest('expert'));
        expect(expertHtml).toContain('Tool call: search_concepts');
        expect(expertHtml).toContain('Query');
        expect(expertHtml).toContain('Returned count');
        expect(expertHtml).toContain('Returned IDs');
        expect(expertHtml).toContain('Observation source');
        expect(expertHtml).toContain('Returned capability result');
        expect(expertHtml).toContain('#V#university_of_auckland');
        expect(expertHtml).toContain('Concept ID');
        expect(expertHtml).toContain('#V#school_of_computer_science');
    });

    test('keeps bounded Gmail metadata and live predicate identifiers semantic across modes', () => {
        const gmailOperation = {
            schema_version: 'thinking_semantic_operation.v1',
            operation_id: 'operation-gmail-get',
            lifecycle_status: 'succeeded',
            capability: {
                id: 'gmail_get_message',
                label: 'Gmail Get Message',
                kind: 'registered_tool',
                execution_method: 'gmail_get_message'
            },
            arguments: [
                {
                    role: 'mailbox',
                    label: 'Mailbox',
                    source_argument: 'profile',
                    value_kind: 'identifier',
                    value: 'vonwitbrock-gmail',
                    display: 'Vonwitbrock Gmail'
                },
                {
                    role: 'message',
                    label: 'Message ID',
                    source_argument: 'message_id',
                    value_kind: 'identifier',
                    value: '19c123',
                    display: '19c123'
                }
            ],
            focus: {
                role: 'mailbox',
                label: 'Mailbox profile',
                source_argument: 'profile',
                value_kind: 'identifier',
                value: 'vonwitbrock-gmail',
                display: 'Vonwitbrock Gmail'
            },
            observation: {
                count_is_lower_bound: false,
                items: [{
                    name: 'Thesis Submission and Examiner Nomination',
                    identifier: '19c123',
                    identifier_kind: 'message'
                }],
                details: [
                    {
                        label: 'Mailbox',
                        source_field: 'authorised_email',
                        value_kind: 'email',
                        value: 'zhanvonwitbrock@gmail.com'
                    },
                    {
                        label: 'Sender',
                        source_field: 'sender',
                        value_kind: 'text',
                        value: 'Xianda Zheng <xzhe162@aucklanduni.ac.nz>'
                    },
                    {
                        label: 'Date',
                        source_field: 'date',
                        value_kind: 'text',
                        value: 'Wed, 5 Aug 2026 19:48:06 +0800'
                    }
                ]
            },
            summary: 'Gmail Get Message returned Thesis Submission and Examiner Nomination '
                + 'for Mailbox profile: Vonwitbrock Gmail '
                + '(Mailbox: zhanvonwitbrock@gmail.com; '
                + 'Sender: Xianda Zheng <xzhe162@aucklanduni.ac.nz>; '
                + 'Date: Wed, 5 Aug 2026 19:48:06 +0800).',
            visibility: 'conversation_scope',
            verification: {
                status: 'receipt_only',
                canonical_read_back_present: false,
                source: 'effect_receipt'
            }
        };
        const predicateOperation = {
            schema_version: 'thinking_semantic_operation.v1',
            operation_id: 'operation-predicate-incidence',
            lifecycle_status: 'succeeded',
            capability: {
                id: 'get_predicate_incidence',
                label: 'Get Predicate Incidence',
                kind: 'registered_tool',
                execution_method: 'get_predicate_incidence'
            },
            arguments: [],
            observation: {
                count: 1,
                count_source: 'total_predicates',
                count_is_lower_bound: false,
                collection_source: 'predicates',
                items: [{
                    name: 'Has Name',
                    identifier: 'hasName',
                    identifier_kind: 'predicate'
                }]
            },
            summary: 'Get Predicate Incidence returned 1 predicate: Has Name.',
            visibility: 'conversation_scope',
            verification: {
                status: 'receipt_only',
                canonical_read_back_present: false,
                source: 'effect_receipt'
            }
        };
        const request = {
            latestProgress: {
                status: 'tool_completed',
                stage: 'adaptive_research',
                tool_history: [
                    { tool: 'gmail_get_message', success: true, semanticOperation: gmailOperation },
                    {
                        tool: 'get_predicate_incidence',
                        success: true,
                        semanticOperation: predicateOperation
                    }
                ]
            }
        };

        const defaultHtml = __testOnly_renderThinkingCardBodyHTML(request, { mode: 'default' });
        expect(defaultHtml).toContain('zhanvonwitbrock@gmail.com');
        expect(defaultHtml).toContain('Thesis Submission and Examiner Nomination');
        expect(defaultHtml).toContain('Has Name');
        expect(defaultHtml).not.toContain('Tool call: gmail_get_message');

        const expertHtml = __testOnly_renderThinkingCardBodyHTML(request, { mode: 'expert' });
        expect(expertHtml).toContain('Mailbox profile');
        expect(expertHtml).toContain('Message ID');
        expect(expertHtml).toContain('Xianda Zheng');
        expect(expertHtml).toContain('Returned IDs');
        expect(expertHtml).toContain('hasName');
    });

    test('shows represented workflow names by default and keeps both machine identities inspectable', () => {
        const semanticOperation = {
            schema_version: 'thinking_semantic_operation.v1',
            operation_id: 'operation-arxiv-workflow',
            lifecycle_status: 'succeeded',
            capability: {
                id: 'represented_workflow_0348c4f884fc88757dcf',
                label: 'Arxiv Paper Representation Workflow',
                kind: 'represented_workflow',
                execution_method: 'workflow_execute'
            },
            arguments: [{
                role: 'workflow',
                label: 'Workflow',
                source_argument: 'workflow_id',
                value_kind: 'workflow',
                value: '#V#arxiv_paper_representation_workflow',
                display: 'Arxiv Paper Representation Workflow',
                concept_id: '#V#arxiv_paper_representation_workflow'
            }],
            summary: 'Finished Arxiv Paper Representation Workflow.',
            visibility: 'conversation_scope',
            verification: {
                status: 'receipt_only',
                canonical_read_back_present: false,
                source: 'effect_receipt'
            },
            outcome: { status: 'succeeded', success: true }
        };
        const createRequest = (mode) => ({
            thinkingCardMode: mode,
            latestProgress: {
                status: 'completed',
                stage: 'adaptive_research',
                tool_history: [{
                    tool: semanticOperation.capability.id,
                    callId: 'call-arxiv-workflow',
                    success: true,
                    resultSummary: semanticOperation.summary,
                    semanticOperation
                }]
            }
        });

        const defaultHtml = __testOnly_renderThinkingCardBodyHTML(createRequest('default'));
        expect(defaultHtml).toContain('Finished Arxiv Paper Representation Workflow');
        expect(defaultHtml).not.toContain('represented_workflow_0348c4f884fc88757dcf');
        expect(defaultHtml).not.toContain('#V#arxiv_paper_representation_workflow');

        const expertHtml = __testOnly_renderThinkingCardBodyHTML(createRequest('expert'));
        expect(expertHtml).toContain('Arxiv Paper Representation Workflow');
        expect(expertHtml).toContain('Workflow: Arxiv Paper Representation Workflow');
        expect(expertHtml).toContain('Workflow ID');
        expect(expertHtml).toContain('#V#arxiv_paper_representation_workflow');
        expect(expertHtml).not.toContain('Tool call: represented_workflow_0348c4f884fc88757dcf');

        const debugHtml = __testOnly_renderThinkingCardBodyHTML(createRequest('debug'));
        expect(debugHtml).toContain('Tool call: represented_workflow_0348c4f884fc88757dcf');
        expect(debugHtml).toContain('Capability ID');
        expect(debugHtml).toContain('represented_workflow_0348c4f884fc88757dcf');
        expect(debugHtml).toContain('workflow_execute');
    });

    test('recovers a represented workflow name from legacy completed history', () => {
        const capabilityId = 'represented_workflow_0348c4f884ec88757dcf';
        const opaqueLabel = 'Represented Workflow 0348C4F884Ec88757Dcf';
        const semanticOperation = {
            schema_version: 'thinking_semantic_operation.v1',
            operation_id: 'operation-legacy-arxiv-workflow',
            lifecycle_status: 'failed',
            capability: {
                id: capabilityId,
                label: opaqueLabel,
                kind: 'represented_workflow',
                execution_method: 'workflow_execute'
            },
            arguments: [],
            summary: `${opaqueLabel} did not succeed.`,
            visibility: 'conversation_scope',
            outcome: {
                status: 'failed',
                success: false,
                workflow_id: '#V#arxiv_paper_representation_workflow'
            },
            verification: {
                status: 'receipt_only',
                canonical_read_back_present: false,
                source: 'effect_receipt'
            }
        };
        const createRequest = (mode) => ({
            thinkingCardMode: mode,
            latestProgress: {
                status: 'completed',
                stage: 'adaptive_research',
                tool_history: [{
                    tool: capabilityId,
                    capability_kind: 'represented_workflow',
                    represented_workflow_id: '#V#arxiv_paper_representation_workflow',
                    success: false,
                    resultSummary: semanticOperation.summary,
                    semanticOperation
                }]
            }
        });

        const defaultHtml = __testOnly_renderThinkingCardBodyHTML(createRequest('default'));
        expect(defaultHtml).toContain('Arxiv Paper Representation Workflow did not succeed');
        expect(defaultHtml).not.toContain(opaqueLabel);
        expect(defaultHtml).not.toContain(capabilityId);

        const expertHtml = __testOnly_renderThinkingCardBodyHTML(createRequest('expert'));
        expect(expertHtml).toContain('Workflow: Arxiv Paper Representation Workflow');
        expect(expertHtml).toContain('#V#arxiv_paper_representation_workflow');
        expect(expertHtml).not.toContain(`Tool call: ${capabilityId}`);

        const debugHtml = __testOnly_renderThinkingCardBodyHTML(createRequest('debug'));
        expect(debugHtml).toContain(`Tool call: ${capabilityId}`);
        expect(debugHtml).toContain('Arxiv Paper Representation Workflow did not succeed');
    });

    test('adds bounded semantic IDs and verification in Expert, then execution details only in Debug', () => {
        const semanticOperation = {
            schema_version: 'thinking_semantic_operation.v1',
            operation_id: 'operation-semantic-relation',
            lifecycle_status: 'completed',
            capability: {
                id: 'add_relationship',
                label: 'Add Relationship',
                kind: 'registered_tool',
                execution_method: 'vontology.add_relationship'
            },
            arguments: [
                {
                    role: 'subject',
                    label: 'Subject',
                    source_argument: 'subject_concept_id',
                    value_kind: 'concept',
                    value: '#V#nathan_young_doctoral_candidature_situation',
                    display: 'Nathan Young Doctoral Candidature Situation',
                    concept_id: '#V#nathan_young_doctoral_candidature_situation'
                },
                {
                    role: 'predicate',
                    label: 'Relation',
                    source_argument: 'predicate',
                    value_kind: 'predicate',
                    value: '#V#has_doctoral_supervisor',
                    display: 'Has Doctoral Supervisor',
                    concept_id: '#V#has_doctoral_supervisor'
                },
                {
                    role: 'object',
                    label: 'Object',
                    source_argument: 'target_concept_id',
                    value_kind: 'concept',
                    value: '#V#robert_amor',
                    display: 'Robert Amor',
                    concept_id: '#V#robert_amor'
                }
            ],
            summary: 'Add Relationship reported that no change was needed: '
                + 'Subject: Nathan Young Doctoral Candidature Situation; '
                + 'Relation: Has Doctoral Supervisor; Object: Robert Amor.',
            visibility: 'conversation_scope',
            verification: {
                status: 'receipt_only',
                canonical_read_back_present: false,
                source: 'effect_receipt'
            },
            outcome: {
                status: 'completed',
                success: true,
                changed: false,
                effect_status: 'completed',
                effect_id: 'effect-semantic-relation',
                evidence_id: 'evidence-semantic-relation',
                outcome_finality: 'effect_receipt'
            }
        };
        const createRequest = (mode) => ({
            thinkingCardMode: mode,
            promptRaw: 'Re-assert the existing supervision relationship.',
            latestProgress: {
                status: 'completed',
                stage: 'adaptive_research',
                semantic_operation: semanticOperation,
                tool_history: [{
                    tool: 'add_relationship',
                    phase: 'adaptive_research',
                    resultSummary: semanticOperation.summary,
                    success: true,
                    callId: 'call-semantic-relation',
                    semanticOperation
                }]
            }
        });

        const defaultHtml = __testOnly_renderThinkingCardBodyHTML(createRequest('default'));
        expect(defaultHtml).toContain('Add Relationship reported that no change was needed');
        expect(defaultHtml).not.toContain('Subject ID');
        expect(defaultHtml).not.toContain('#V#nathan_young_doctoral_candidature_situation');
        expect(defaultHtml).not.toContain('effect-semantic-relation');

        const expertHtml = __testOnly_renderThinkingCardBodyHTML(createRequest('expert'));
        expect(expertHtml).toContain('Add Relationship reported that no change was needed');
        expect(expertHtml).toContain('Subject ID');
        expect(expertHtml).toContain('#V#nathan_young_doctoral_candidature_situation');
        expect(expertHtml).toContain('Relation ID');
        expect(expertHtml).toContain('#V#has_doctoral_supervisor');
        expect(expertHtml).toContain('Object ID');
        expect(expertHtml).toContain('#V#robert_amor');
        expect(expertHtml).toContain('Tool receipt only; canonical read-back not recorded');
        expect(expertHtml).toContain('Reported change');
        expect(expertHtml).not.toContain('effect-semantic-relation');
        expect(expertHtml).not.toContain('vontology.add_relationship');

        const debugHtml = __testOnly_renderThinkingCardBodyHTML(createRequest('debug'));
        expect(debugHtml).toContain('Add Relationship reported that no change was needed');
        expect(debugHtml).toContain('Tool call ID');
        expect(debugHtml).toContain('call-semantic-relation');
        expect(debugHtml).toContain('Semantic operation ID');
        expect(debugHtml).toContain('operation-semantic-relation');
        expect(debugHtml).toContain('Semantic schema');
        expect(debugHtml).toContain('thinking_semantic_operation.v1');
        expect(debugHtml).not.toContain('effect-semantic-relation');
        expect(debugHtml).not.toContain('evidence-semantic-relation');
        expect(debugHtml).toContain('Lifecycle');
        expect(debugHtml).toContain('Execution method');
        expect(debugHtml).toContain('vontology.add_relationship');
        expect(debugHtml).toContain('Visibility');
        expect(debugHtml).toContain('conversation_scope');
    });

    test('keeps a completed semantic receipt in history without replacing later current activity', () => {
        const semanticOperation = {
            schema_version: 'thinking_semantic_operation.v1',
            operation_id: 'operation-completed-relation',
            lifecycle_status: 'completed',
            capability: {
                id: 'add_relationship',
                label: 'Add Relationship'
            },
            arguments: [],
            summary: 'Add Relationship reported the doctoral supervisor relation.',
            visibility: 'conversation_scope'
        };
        const request = {
            promptRaw: 'Represent the supervision information.',
            latestProgress: {
                status: 'heartbeat',
                stage: 'final_synthesis',
                result_summary: 'Synthesising from accumulated evidence.',
                semantic_operation: semanticOperation,
                tool_history: [{
                    tool: 'add_relationship',
                    phase: 'adaptive_research',
                    resultSummary: semanticOperation.summary,
                    success: true,
                    semanticOperation
                }]
            }
        };

        const viewModel = __testOnly_buildThinkingCardProgressViewModel(request);
        expect(viewModel.current_activity).toBe('Synthesising from accumulated evidence.');

        const html = __testOnly_renderThinkingCardBodyHTML(request);
        expect(html).toContain('Synthesising from accumulated evidence.');
        expect(html).toContain('Add Relationship reported the doctoral supervisor relation.');
    });

    test('escapes and bounds semantic receipt values, and ignores unsupported structures', () => {
        const longId = `#V#${'x'.repeat(600)}`;
        const semanticOperation = {
            schema_version: 'thinking_semantic_operation.v1',
            operation_id: 'operation-unsafe-display',
            lifecycle_status: 'completed',
            capability: {
                id: 'add_relationship',
                label: '<img src=x onerror=alert(1)>',
                kind: 'registered_tool',
                execution_method: 'add_relationship'
            },
            arguments: [{
                role: 'subject',
                source_argument: 'subject_concept_id',
                value_kind: 'concept',
                value: longId,
                display: '<script>alert(1)</script>',
                concept_id: longId
            }],
            summary: '<img src=x onerror=alert(1)> worked',
            visibility: 'conversation_scope',
            verification: {
                status: 'verified',
                canonical_read_back_present: true,
                source: 'canonical_read_back'
            },
            outcome: { status: 'completed', success: true }
        };
        const html = __testOnly_renderThinkingCardBodyHTML({
            thinkingCardMode: 'expert',
            latestProgress: {
                tool_history: [{
                    tool: 'add_relationship',
                    success: true,
                    semantic_operation: semanticOperation
                }]
            }
        });

        expect(html).not.toContain('<img src=x');
        expect(html).not.toContain('<script>alert(1)</script>');
        expect(html).toContain('&lt;img src=x onerror=alert(1)&gt; worked');
        expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
        expect(html).not.toContain(longId);
        expect(html).toContain('Canonical read-back verified');

        const fallbackHtml = __testOnly_renderThinkingCardBodyHTML({
            thinkingCardMode: 'expert',
            toolUseProgressHistory: [{
                tool: 'fetch_concept',
                resultSummary: 'Fetched the concept.',
                success: true,
                semanticOperation: {
                    ...semanticOperation,
                    schema_version: 'thinking_semantic_operation.v2'
                }
            }]
        });
        expect(fallbackHtml).toContain('Fetched the concept.');
        expect(fallbackHtml).not.toContain('Canonical read-back verified');
        expect(fallbackHtml).not.toContain('Subject ID');
    });

    test('prefers canonical latest progress tool history over stale local tool history', () => {
        const request = {
            toolUseProgressHistory: [{
                tool: 'download_paper',
                resultSummary: 'Downloaded: 2510.06018',
                success: null
            }],
            latestProgress: {
                tool_history: [{
                    tool: 'download_paper',
                    resultSummary: 'Downloaded: 2510.06018',
                    success: true
                }],
                tool_call_count: 1,
                tool_success_count: 1,
                tool_failure_count: 0,
                tool_pending_count: 0
            },
            workflowStagePath: {
                path: [
                    { stage_id: 'tool_execute', stage_label: 'Execute tool calls' }
                ]
            }
        };

        const html = __testOnly_renderThinkingCardBodyHTML(request);
        expect(html).toContain('download_paper');
        expect(html).toContain('Downloaded: 2510.06018');
        expect(html).toContain('thinking-card-tool-status success');

        const diagnosticsPayload = __testOnly_buildThinkingDiagnosticsPayload(request);
        expect(diagnosticsPayload.tool_history).toEqual([
            expect.objectContaining({
                tool: 'download_paper',
                resultSummary: 'Downloaded: 2510.06018',
                success: true
            })
        ]);
        expect(diagnosticsPayload.stage_diagnostics).toEqual([
            expect.objectContaining({
                stage_id: 'tool_execute',
                diagnostics: expect.objectContaining({
                    tool_call_count: 1,
                    tool_success_count: 1,
                    tool_failure_count: 0,
                    tool_pending_count: 0
                })
            })
        ]);
    });

    test('syncs canonical preserved histories from progress payloads', () => {
        const phaseHistory = Array.from({ length: 45 }, (_, index) => ({
            phase: `phase_${index}`,
            phaseLabel: `Phase ${index}`,
            timestamp: index + 1
        }));
        const request = {
            activityHistory: [{ label: 'Stale row' }],
            progressEvents: [{ stage: 'stale_stage' }],
            phaseHistory: [{ phase: 'stale_phase' }],
            stageDiagnostics: [{ stage_id: 'stale_stage' }]
        };
        const progress = {
            phase_history: phaseHistory,
            progress_events: [
                { stage: 'context_build', status: 'phase_transition' },
                { stage: 'response_finalising', status: 'heartbeat' }
            ],
            activity_history: [
                { stage: 'context_build', label: 'Build context', state: 'success' },
                { stage: 'response_finalising', label: 'Finalising response', state: 'pending' }
            ],
            stage_diagnostics: [
                { stage_id: 'context_build', stage_label: 'Build context' },
                { stage_id: 'response_finalising', stage_label: 'Finalising response' }
            ]
        };

        expect(__testOnly_syncThinkingCanonicalHistoriesFromProgress(request, progress)).toBe(true);
        expect(request.phaseHistory).toEqual(progress.phase_history);
        expect(request.progressEvents).toEqual(progress.progress_events);
        expect(request.activityHistory).toEqual(progress.activity_history);
        expect(request.stageDiagnostics).toEqual(progress.stage_diagnostics);

        const diagnosticsPayload = __testOnly_buildThinkingDiagnosticsPayload({
            ...request,
            latestProgress: progress,
            clientRequestId: 'req-canonical',
            promptRaw: 'https://arxiv.org/abs/2602.20478'
        });
        expect(diagnosticsPayload.phase_history).toEqual(progress.phase_history);
        expect(diagnosticsPayload.progress_events).toEqual(progress.progress_events);
        expect(diagnosticsPayload.activity_history).toEqual(progress.activity_history);
        expect(diagnosticsPayload.stage_diagnostics).toEqual([
            expect.objectContaining({ stage_id: 'context_build' }),
            expect.objectContaining({ stage_id: 'response_finalising' })
        ]);
        expect(diagnosticsPayload.phase_history).toHaveLength(45);
        expect(diagnosticsPayload.phase_history[0]).toEqual(expect.objectContaining({ phase: 'phase_0' }));
    });

    test('syncs canonical state from turn execution diagnostics payloads', () => {
        const request = {
            latestProgress: { stage: 'stale_stage' },
            workflowStagePath: { path: [{ stage_id: 'stale_stage' }] },
            workflowDiscovery: { match_count: 0 },
            phaseHistory: [{ phase: 'stale_phase' }],
            progressEvents: [{ stage: 'stale_stage' }],
            activityHistory: [{ label: 'Stale activity' }],
            stageDiagnostics: [{ stage_id: 'stale_stage' }]
        };
        const diagnostics = {
            latest_progress: {
                stage: 'completion_gate',
                completion_gate_decision: 'follow_up_required'
            },
            workflow_stage_path: {
                path: [
                    { stage_id: 'workflow_dispatch_prepare', stage_label: 'Workflow dispatch preparation' },
                    { stage_id: 'completion_gate', stage_label: 'Completion gate' }
                ]
            },
            workflow_discovery: {
                match_count: 1,
                matches: [
                    {
                        concept_id: '#V#tool_calling_workflow',
                        name: 'Tool calling workflow'
                    }
                ]
            },
            workflow_selection: {
                selected_workflow_id: '#V#tool_calling_workflow',
                selected_workflow_name: 'Tool calling workflow',
                selector_verdict: 'tool_seeking',
                selector_source: 'selector'
            },
            workflow_routing_diagnostics: {
                schema_version: 'workflow_routing_diagnostics.v1',
                selected_workflow_id: '#V#tool_calling_workflow',
                dispatch: {
                    dispatch_workflow_id: '#V#tool_calling_workflow',
                    dispatch_terminal_status: 'completed'
                }
            },
            phase_history: [{ phase: 'completion_gate' }],
            progress_events: [{ stage: 'completion_gate', status: 'completed' }],
            activity_history: [{ label: 'Completion gate', state: 'success' }],
            stage_diagnostics: [
                {
                    stage_id: 'completion_gate',
                    stage_label: 'Completion gate',
                    completion_gate: {
                        decision: 'follow_up_required',
                        blocking_effect_ids: ['effect_tool_execution_1']
                    }
                }
            ],
            timing_summary: {
                schema_version: 'turn_timing_summary.v1',
                span_count: 3,
                stored_span_count: 3,
                dropped_span_count: 0,
                slowest_spans: [
                    {
                        stage_id: 'workflow_routing',
                        operation_kind: 'llm_call',
                        operation_name: 'gpt-5-mini',
                        duration_ms: 42000
                    }
                ]
            },
            timing_breakdown: {
                schema_version: 'conversation_turn_timing_breakdown.v1',
                slowest_spans: [
                    {
                        stage_id: 'workflow_routing',
                        operation_kind: 'llm_call',
                        operation_name: 'gpt-5-mini',
                        duration_ms: 42000
                    }
                ],
                operation_totals: [
                    {
                        operation_kind: 'llm_call',
                        operation_name: 'gpt-5-mini',
                        span_count: 1,
                        duration_ms: 42000
                    }
                ],
                model_prompt_summary: [
                    {
                        stage_id: 'workflow_routing',
                        provider: 'openai',
                        model: 'gpt-5-mini',
                        prompt_id: '#V#workflow_selector_prompt',
                        call_count: 1,
                        duration_ms: 42000
                    }
                ]
            }
        };

        expect(__testOnly_syncThinkingCanonicalStateFromTurnExecutionDiagnostics(request, diagnostics)).toBe(true);
        expect(request.latestProgress).toEqual(diagnostics.latest_progress);
        expect(request.workflowStagePath).toEqual(diagnostics.workflow_stage_path);
        expect(request.workflowDiscovery).toEqual(diagnostics.workflow_discovery);
        expect(request.workflowSelection).toEqual(diagnostics.workflow_selection);
        expect(request.workflowRoutingDiagnostics).toEqual(diagnostics.workflow_routing_diagnostics);
        expect(request.phaseHistory).toEqual(diagnostics.phase_history);
        expect(request.progressEvents).toEqual(diagnostics.progress_events);
        expect(request.activityHistory).toEqual(diagnostics.activity_history);
        expect(request.stageDiagnostics).toEqual(diagnostics.stage_diagnostics);
        expect(request.timingSummary).toEqual(expect.objectContaining({
            schema_version: 'turn_timing_summary.v1',
            span_count: 3,
            stored_span_count: 3,
            dropped_span_count: 0,
            slowest_spans: [
                expect.objectContaining({
                    stage_id: 'workflow_routing',
                    operation_kind: 'llm_call',
                    operation_name: 'gpt-5-mini',
                    duration_ms: 42000
                })
            ]
        }));
        expect(request.timingBreakdown).toEqual(expect.objectContaining({
            slowest_spans: [
                expect.objectContaining({
                    stage_id: 'workflow_routing',
                    operation_kind: 'llm_call',
                    operation_name: 'gpt-5-mini',
                    duration_ms: 42000
                })
            ],
            operation_totals: [
                expect.objectContaining({
                    operation_kind: 'llm_call',
                    operation_name: 'gpt-5-mini',
                    span_count: 1,
                    duration_ms: 42000
                })
            ],
            model_prompt_summary: [
                expect.objectContaining({
                    stage_id: 'workflow_routing',
                    provider: 'openai',
                    model: 'gpt-5-mini',
                    prompt_id: '#V#workflow_selector_prompt',
                    call_count: 1,
                    duration_ms: 42000
                })
            ]
        }));
    });

    test('prefers backend elapsed time and preserves canonical workflow selection and routing diagnostics', () => {
        const diagnosticsPayload = __testOnly_buildThinkingDiagnosticsPayload({
            clientRequestId: 'req-routing',
            promptRaw: 'Run the meeting invitation test',
            thinkingStartedAtMs: Date.now() - 20000,
            workflowSelection: {
                selected_workflow_id: '#V#tool_calling_workflow',
                selector_verdict: 'tool_seeking',
                selector_source: 'selector'
            },
            workflowRoutingDiagnostics: {
                schema_version: 'workflow_routing_diagnostics.v1',
                selected_workflow_id: '#V#tool_calling_workflow',
                dispatch: {
                    dispatch_workflow_id: '#V#tool_calling_workflow'
                },
                selector: {
                    prompt: { text: 'Select workflow', char_count: 15 },
                    response: { text: '#V#tool_calling_workflow', char_count: 24 },
                    fallback_used: true,
                    primary_fallback_failure_kind: 'provider_unreachable'
                }
            },
            latestProgress: {
                elapsed_ms: 85641
            }
        });

        expect(diagnosticsPayload.elapsed_ms).toBe(85641);
        expect(diagnosticsPayload.workflow_selection).toEqual(
            expect.objectContaining({
                selected_workflow_id: '#V#tool_calling_workflow',
                selector_verdict: 'tool_seeking',
                selector_source: 'selector'
            })
        );
        expect(diagnosticsPayload.workflow_routing_diagnostics).toEqual(
            expect.objectContaining({
                schema_version: 'workflow_routing_diagnostics.v1',
                selected_workflow_id: '#V#tool_calling_workflow',
                selector: expect.objectContaining({
                    fallback_used: true,
                    primary_fallback_failure_kind: 'provider_unreachable'
                })
            })
        );
    });

    test('thinking card promotes selected workflow execution over auxiliary finalisation LLM input', () => {
        const request = {
            clientRequestId: 'req-workflow-evidence',
            promptRaw: 'Run the represented workflow',
            thinkingCardMode: 'expert',
            latestProgress: {
                status: 'follow_up_required',
                stage: 'response_finalising',
                progress_view_model: {
                    schema_version: 'thinking_card_progress_view_model.v1',
                    source_authority: 'derived_from_live_telemetry',
                    objective_summary: 'Run the represented workflow',
                    current_activity: 'The turn completed, but a follow-up step is still required.',
                    llm_input_lifecycle: {
                        state: 'completed',
                        model: 'gpt-5.4-mini',
                        prompt_preview: {
                            text: 'You generate quick-reply button options for a chat UI.',
                            char_count: 54
                        },
                        response_preview: {
                            text: '[]',
                            char_count: 2
                        }
                    }
                }
            },
            workflowStagePath: {
                workflow_id: '#V#chat_narration_workflow',
                selected_workflow_id: null,
                observed_workflow_ids: ['#V#chat_narration_workflow'],
                path: [
                    {
                        stage_id: 'narration',
                        stage_label: 'Narration rendering',
                        workflow_id: '#V#chat_narration_workflow'
                    },
                    {
                        stage_id: 'response_finalising',
                        stage_label: 'Finalising response'
                    }
                ]
            },
            workflowRoutingDiagnostics: {
                schema_version: 'workflow_routing_diagnostics.v1',
                selected_workflow_id: '#V#example_selected_workflow',
                selector_source: 'selector',
                dispatch: {
                    selected_execution_mode: 'custom_workflow',
                    dispatch_workflow_id: '#V#example_selected_workflow',
                    dispatch_terminal_status: 'completed',
                    custom_workflow_execution: {
                        observed: true,
                        workflow_id: '#V#example_selected_workflow',
                        workflow_instance_id: 'instance-123',
                        terminal_status: 'completed',
                        final_state: '#V#workflow_done',
                        action_completed_count: 11,
                        action_success_count: 11,
                        action_failure_count: 0,
                        terminal_effect_count: 0,
                        durable_side_effect_count: 0
                    },
                    required_tool_obligation_blocking_failure_codes: [
                        'required_tool_not_planned',
                        'mutation_succeeded_readback_missing'
                    ],
                    required_tool_obligations: {
                        unsatisfied_required_tools: [
                            'gmail_list_messages',
                            'fetch_concept'
                        ],
                        blocking_failure_codes: [
                            'required_tool_not_planned',
                            'mutation_succeeded_readback_missing'
                        ]
                    }
                }
            }
        };

        const viewModel = __testOnly_buildThinkingCardProgressViewModel(request);
        expect(viewModel.workflow_execution_summary.summary_text).toContain('terminal status completed');
        expect(viewModel.workflow_verification_summary).toContain('unsatisfied required tools');

        const html = __testOnly_renderThinkingCardBodyHTML(request);
        expect(html).toContain('Workflow execution');
        expect(html).toContain('terminal status completed');
        expect(html).toContain('Selected workflow execution');
        expect(html).toContain('#V#example_selected_workflow');
        expect(html).toContain('unsatisfied required tools');
        expect(html).not.toContain('You generate quick-reply button options');
        expect(html).not.toContain('Prepared input');
    });

    test('default synopsis honours the progress precedence contract without violation when evidence is rendered (JVNAUTOSCI-2381)', () => {
        const telemetry = __testOnly_getThinkingPrecedenceTelemetry();
        const before = telemetry.selected_workflow_execution_missing;
        const request = {
            clientRequestId: 'req-contract-ok',
            thinkingCardMode: 'default',
            latestProgress: {
                request_id: 'req-contract-ok',
                status: 'heartbeat',
                stage: 'response_finalising',
                progress_view_model: {
                    schema_version: 'thinking_card_progress_view_model.v1',
                    source_authority: 'derived_from_live_telemetry',
                    objective_summary: 'Run the workflow',
                    workflow_execution_summary: {
                        workflow_id: '#V#demo',
                        terminal_status: 'completed',
                        observed: true,
                        summary_text: 'Workflow #V#demo running with terminal status completed'
                    },
                    execution_interpretation: {
                        schema_version: 'thinking_interpretability.v1',
                        execution_family: 'selected_workflow',
                        progress_kind: 'workflow_execution',
                        identity_summary: 'Selected workflow: Demo (#V#demo)',
                        step_summary: 'Finalising response after Fetch concept',
                        selected_workflow_id: '#V#demo',
                        selected_workflow_name: 'Demo',
                        post_processing_only: true,
                        progress_contract: {
                            schema_version: 'thinking_progress_contract.v1',
                            precedence_rule: 'selected_workflow_execution_before_finalisation',
                            default_row_precedence: ['selected_workflow_execution', 'finalisation', 'auxiliary'],
                            selected_workflow_evidence_present: true,
                            selected_workflow_evidence_sources: ['progress.selected_workflow_id'],
                            blocker_present: false,
                            finalisation_demoted: true
                        }
                    }
                }
            }
        };

        const html = __testOnly_renderThinkingCardBodyHTML(request);
        expect(html).toContain('Workflow execution');
        expect(html).not.toContain('data-thinking-precedence-violation');
        const container = document.createElement('div');
        container.innerHTML = html;
        const text = container.textContent || '';
        expect(text.indexOf('Workflow execution')).toBeLessThan(text.indexOf('Progress meaning'));
        expect(telemetry.selected_workflow_execution_missing).toBe(before);
    });

    test('default synopsis flags a precedence violation when selected-workflow evidence is present but omitted (JVNAUTOSCI-2381)', () => {
        const telemetry = __testOnly_getThinkingPrecedenceTelemetry();
        const before = telemetry.selected_workflow_execution_missing;
        const request = {
            clientRequestId: 'req-contract-violation',
            thinkingCardMode: 'default',
            latestProgress: {
                request_id: 'req-contract-violation',
                status: 'heartbeat',
                stage: 'response_finalising',
                progress_view_model: {
                    schema_version: 'thinking_card_progress_view_model.v1',
                    source_authority: 'derived_from_live_telemetry',
                    objective_summary: 'Run the workflow',
                    current_activity: 'Assembling the final response payload.',
                    execution_interpretation: {
                        schema_version: 'thinking_interpretability.v1',
                        execution_family: 'chat_response',
                        progress_kind: 'post_processing',
                        identity_summary: 'Direct chat response',
                        step_summary: 'Finalising response',
                        post_processing_only: true,
                        progress_contract: {
                            schema_version: 'thinking_progress_contract.v1',
                            precedence_rule: 'selected_workflow_execution_before_finalisation',
                            default_row_precedence: ['selected_workflow_execution', 'finalisation', 'auxiliary'],
                            selected_workflow_evidence_present: true,
                            selected_workflow_evidence_sources: ['workflow_routing_diagnostics.selected_workflow_id'],
                            blocker_present: false,
                            finalisation_demoted: false
                        }
                    }
                }
            }
        };

        const html = __testOnly_renderThinkingCardBodyHTML(request);
        expect(html).toContain('data-thinking-precedence-violation="selected_workflow_execution_missing"');
        expect(telemetry.selected_workflow_execution_missing).toBe(before + 1);
        expect(telemetry.last_violation).not.toBeNull();
        expect(telemetry.last_violation.evidence_sources).toContain('workflow_routing_diagnostics.selected_workflow_id');
    });

    test('surfaces live prepared and sent LLM request previews in stage diagnostics', () => {
        const request = {
            clientRequestId: 'req-live-llm',
            thinkingCardMode: 'debug',
            promptRaw: 'tell me about the current user',
            latestProgress: {
                status: 'llm_call_start',
                stage: 'workflow_dispatch_prepare',
                phase: 'workflow_dispatch_prepare',
                model: 'gemma4:26b',
                provider: 'ollama',
                llm_request_state: 'sent',
                llm_request_prepared_at_utc: '2026-04-15T01:02:03Z',
                llm_request_sent_at_utc: '2026-04-15T01:02:04Z',
                fallback_attempt_no: 1,
                fallback_candidate_count: 3,
                llm_request: {
                    prompt: {
                        text: 'Answer using the authenticated current user context.',
                        char_count: 49
                    },
                    context_summary: {
                        message_count: 3,
                        leading_system_message_count: 1,
                        role_counts: { system: 1, user: 1, assistant: 1 },
                        total_content_chars: 128
                    },
                    context_message_count: 3
                }
            },
            workflowStagePath: {
                path: [
                    {
                        stage_id: 'workflow_dispatch_prepare',
                        stage_label: 'Workflow dispatch preparation'
                    }
                ]
            },
            stageDiagnostics: [
                {
                    stage_id: 'workflow_dispatch_prepare',
                    stage_label: 'Workflow dispatch preparation',
                    llm_input_recorded: false,
                    llm_output_recorded: false,
                    llm_exchange_record_count: 0
                }
            ]
        };

        const diagnosticsPayload = __testOnly_buildThinkingDiagnosticsPayload(request);
        expect(diagnosticsPayload.schema_version).toBe('thinking_diagnostics_snapshot.v1');
        expect(diagnosticsPayload.stage_diagnostics).toEqual([
            expect.objectContaining({
                stage_id: 'workflow_dispatch_prepare',
                diagnostics: expect.objectContaining({
                    llm_input_recorded: true,
                    llm_exchange_record_count: 1,
                    llm_request_state: 'sent',
                    llm_selected_model: 'gemma4:26b',
                    latest_llm_exchange: expect.objectContaining({
                        entry_type: 'live_llm_request',
                        llm_request_state: 'sent',
                        selected_model: 'gemma4:26b',
                        prompt_preview: expect.objectContaining({
                            text: 'Answer using the authenticated current user context.'
                        }),
                        context_summary: expect.objectContaining({
                            message_count: 3
                        })
                    })
                })
            })
        ]);

        const html = __testOnly_renderThinkingCardBodyHTML(request);
        expect(html).toContain('Prepared prompt preview');
        expect(html).toContain('Answer using the authenticated current user context.');
        expect(html).toContain('LLM request state');
        expect(html).toContain('Sent');
    });

    test('shows premium backup-key provenance from the active live LLM exchange', () => {
        const request = {
            clientRequestId: 'req-live-premium-backup',
            thinkingCardMode: 'debug',
            promptRaw: 'use the selected premium model',
            latestProgress: {
                status: 'llm_call_chunk',
                stage: 'plain_response',
                phase: 'plain_response',
                model: 'gpt-5.6-luna',
                provider: 'openai',
                llm_request_state: 'received_output',
                llm_transport: {
                    credential_source: 'backup',
                    credential_failover_used: true,
                    primary_credential_failure_kind: 'quota_exhausted'
                },
                llm_request: {
                    prompt: {
                        text: 'Answer using the selected premium model.',
                        char_count: 40
                    },
                    context_summary: { message_count: 2 },
                    context_message_count: 2
                },
                llm_response_preview: {
                    text: 'The response has started.',
                    char_count: 25
                }
            },
            workflowStagePath: {
                path: [{ stage_id: 'plain_response', stage_label: 'Plain response' }]
            },
            stageDiagnostics: []
        };

        const diagnosticsPayload = __testOnly_buildThinkingDiagnosticsPayload(request);
        expect(diagnosticsPayload.stage_diagnostics[0].diagnostics).toEqual(
            expect.objectContaining({
                llm_selected_model: 'gpt-5.6-luna',
                llm_selected_provider: 'openai',
                llm_credential_source: 'backup',
                latest_llm_exchange: expect.objectContaining({
                    credential_source: 'backup'
                })
            })
        );

        const html = __testOnly_renderThinkingCardBodyHTML(request);
        expect(html).toContain(
            'Model: gpt-5.6-luna · Provider: openai · Class: premium · Credential: backup key'
        );
        expect(html).not.toContain('quota_exhausted');
    });

    test('renders full LLM call log toggle in expert mode', () => {
        const request = {
            clientRequestId: 'req-llm-log-toggle',
            thinkingCardMode: 'expert',
            latestProgress: {
                request_id: 'req-llm-log-toggle',
                status: 'pending',
                stage: 'workflow_dispatch'
            }
        };

        const html = __testOnly_renderThinkingCardBodyHTML(request);
        expect(html).toContain('Every LLM interaction (timestamped)');
        expect(html).toContain('View full LLM call log');
        expect(html).toContain('No live LLM events are currently loaded.');
        expect(html).toContain('View the archived call log for completed exchanges');
        expect(html).toContain('data-thinking-action="llm-call-log-toggle"');
    });

    test('makes the LLM interaction log accessible from the default-mode thinking card', () => {
        const request = {
            clientRequestId: 'req-llm-log-default',
            thinkingCardMode: 'default',
            latestProgress: {
                request_id: 'req-llm-log-default',
                status: 'pending',
                stage: 'workflow_dispatch'
            }
        };

        const html = __testOnly_renderThinkingCardBodyHTML(request);
        expect(html).toContain('Every LLM interaction (timestamped)');
        expect(html).toContain('No live LLM events are currently loaded.');
        expect(html).not.toContain('No live LLM events have arrived yet.');
        expect(html).toContain('data-thinking-action="llm-call-log-toggle"');
    });

    test('shows cumulative model tokens and estimated cost in the default Thinking view', () => {
        const request = {
            clientRequestId: 'req-llm-usage-cost',
            thinkingCardMode: 'default',
            latestProgress: {
                request_id: 'req-llm-usage-cost',
                status: 'completed',
                stage: 'completed'
            },
            llmUsageCostSummary: {
                schema_version: 'llm_usage_cost_summary.v1',
                call_count: 1,
                unique_call_count: 1,
                usage: {
                    status: 'reported',
                    input_tokens: 12340,
                    output_tokens: 820,
                    total_tokens: 13160
                },
                estimated_cost: {
                    status: 'estimated',
                    amount: 0.123456,
                    known_amount: 0.123456,
                    currency: 'USD'
                },
                model_identities: [
                    {
                        provider: 'openai',
                        requested_model: 'gpt-requested',
                        selected_model: 'gpt-selected',
                        effective_model: 'gpt-effective',
                        model_identity_source: 'provider_response',
                        call_count: 1
                    }
                ]
            }
        };

        const html = __testOnly_renderThinkingCardBodyHTML(request);
        expect(html).toContain('Model usage');
        expect(html).toContain('openai/gpt-effective');
        expect(html).toContain('12,340 input');
        expect(html).toContain('820 output');
        expect(html).toMatch(/estimated .*0\.123456/);
        expect(html).toContain('1 model call');
    });

    test('reports missing pricing and token coverage as unavailable rather than zero', () => {
        const request = {
            clientRequestId: 'req-llm-usage-unavailable',
            thinkingCardMode: 'default',
            latestProgress: {
                request_id: 'req-llm-usage-unavailable',
                status: 'completed',
                stage: 'completed'
            },
            llmUsageCostSummary: {
                schema_version: 'llm_usage_cost_summary.v1',
                call_count: 1,
                unique_call_count: 1,
                usage: { status: 'unavailable' },
                estimated_cost: {
                    status: 'unavailable',
                    amount: null,
                    known_amount: null,
                    currency: null
                },
                model_identities: [
                    {
                        provider: 'openai',
                        effective_model: 'gpt-unpriced',
                        model_identity_source: 'provider_response',
                        call_count: 1
                    }
                ]
            }
        };

        const html = __testOnly_renderThinkingCardBodyHTML(request);
        expect(html).toContain('cost estimate unavailable');
        expect(html).toContain('token usage unavailable');
        expect(html).not.toContain('$0');
    });

    test('completed turns clarify that archived LLM exchange details are not loaded yet', () => {
        const request = {
            clientRequestId: 'req-llm-log-completed-not-loaded',
            thinkingCardMode: 'debug',
            latestProgress: {
                request_id: 'req-llm-log-completed-not-loaded',
                status: 'completed',
                stage: 'completed'
            },
            thinkingCardProgressViewModel: {
                llm_input_lifecycle: {
                    state: 'completed',
                    model: 'gpt-oss:20b',
                    provider: 'ollama',
                    duration_ms: 55373
                }
            }
        };

        const html = __testOnly_renderThinkingCardBodyHTML(request);
        expect(html).toContain('Every LLM interaction (timestamped)');
        expect(html).toContain('No live LLM events are currently loaded.');
        expect(html).toContain('View the archived call log for completed exchanges');
        expect(html).toContain('timing and auxiliary summaries shown above may come from other telemetry');
        expect(html).not.toContain('No live LLM events have arrived yet.');
    });

    test('shows live LLM send events immediately in the interaction log', () => {
        const request = {
            clientRequestId: 'req-live-llm-log-sent',
            thinkingCardMode: 'expert',
            latestProgress: {
                request_id: 'req-live-llm-log-sent',
                status: 'llm_call_start',
                stage: 'workflow_dispatch',
                diagnostic_events: [
                    {
                        sequence_no: 11,
                        at_utc: '2026-06-02T18:01:02.111000+00:00',
                        status: 'llm_call_start',
                        stage: 'workflow_dispatch',
                        model: 'gpt-5.4-mini',
                        requested_model: 'gpt-requested',
                        selected_model: 'gpt-5.4-mini',
                        effective_model: 'gpt-5.4-mini',
                        provider: 'openai',
                        fallback_attempt_no: 1,
                        llm_request_state: 'sent',
                        llm_request_prepared_at_utc: '2026-06-02T18:01:01.900000+00:00',
                        llm_request_sent_at_utc: '2026-06-02T18:01:02.100000+00:00',
                        llm_request: {
                            prompt: {
                                text: 'LIVE-PROMPT-SENT-IMMEDIATELY',
                                char_count: 28
                            }
                        }
                    }
                ]
            }
        };

        const html = __testOnly_renderThinkingCardBodyHTML(request);
        expect(html).toContain('Every LLM interaction (timestamped)');
        expect(html).toContain('Showing live LLM events currently loaded.');
        expect(html).toContain('View the archived call log for completed exchanges');
        expect(html).toContain('LIVE-PROMPT-SENT-IMMEDIATELY');
        expect(html).toContain('Sent');
        expect(html).toContain('response pending');
        expect(html).toContain('Model lineage: requested gpt-requested · selected gpt-5.4-mini');
        expect(html).not.toContain('effective gpt-5.4-mini');
        expect(html).not.toContain('Full LLM call log not loaded yet.');
    });

    test('updates live LLM interaction rows when the response event arrives', () => {
        const request = {
            clientRequestId: 'req-live-llm-log-response',
            thinkingCardMode: 'expert',
            latestProgress: {
                request_id: 'req-live-llm-log-response',
                status: 'llm_call_chunk',
                stage: 'workflow_dispatch',
                diagnostic_events: [
                    {
                        sequence_no: 21,
                        at_utc: '2026-06-02T18:02:01.000000+00:00',
                        status: 'llm_call_start',
                        stage: 'workflow_dispatch',
                        model: 'gpt-5.4-mini',
                        provider: 'openai',
                        fallback_attempt_no: 1,
                        llm_request_state: 'sent',
                        llm_request_prepared_at_utc: '2026-06-02T18:02:00.900000+00:00',
                        llm_request_sent_at_utc: '2026-06-02T18:02:01.000000+00:00',
                        llm_request: {
                            prompt: {
                                text: 'LIVE-PROMPT-BEFORE-RESPONSE',
                                char_count: 27
                            }
                        }
                    },
                    {
                        sequence_no: 22,
                        at_utc: '2026-06-02T18:02:05.250000+00:00',
                        status: 'llm_call_chunk',
                        stage: 'workflow_dispatch',
                        model: 'gpt-5.4-mini',
                        provider: 'openai',
                        duration_ms: 4250,
                        fallback_attempt_no: 1,
                        llm_request_state: 'received_output',
                        llm_request_prepared_at_utc: '2026-06-02T18:02:00.900000+00:00',
                        llm_request_sent_at_utc: '2026-06-02T18:02:01.000000+00:00',
                        llm_first_output_at_utc: '2026-06-02T18:02:05.250000+00:00',
                        llm_request: {
                            prompt: {
                                text: 'LIVE-PROMPT-BEFORE-RESPONSE',
                                char_count: 27
                            }
                        },
                        llm_response_preview: {
                            text: 'LIVE-RESPONSE-AFTER-OUTPUT',
                            char_count: 26
                        }
                    }
                ]
            }
        };

        const html = __testOnly_renderThinkingCardBodyHTML(request);
        expect(html).toContain('LIVE-PROMPT-BEFORE-RESPONSE');
        expect(html).toContain('LIVE-RESPONSE-AFTER-OUTPUT');
        expect(html).toContain('Received output');
        expect(html).toContain('4250ms');
    });

    test('coalesces prepared and completed live LLM lifecycle events by call id', () => {
        const request = {
            clientRequestId: 'req-live-llm-log-stable-call-id',
            thinkingCardMode: 'expert',
            latestProgress: {
                request_id: 'req-live-llm-log-stable-call-id',
                status: 'llm_call_end',
                stage: 'selected_workflow_execution',
                diagnostic_events: [
                    {
                        sequence_no: 233,
                        at_utc: '2026-06-08T20:09:12.955000+00:00',
                        status: 'llm_request_prepared',
                        stage: 'selected_workflow_execution',
                        workflow_stage_id: 'selected_workflow_execution',
                        call_id: 'llm-stable-123:attempt:1',
                        llm_exchange_id: 'llm-stable-123',
                        llm_request_state: 'prepared',
                        llm_request_prepared_at_utc: '2026-06-08T20:09:12.955000+00:00',
                        llm_request: {
                            prompt: {
                                text: 'STABLE-CALL-ID-PROMPT',
                                char_count: 21
                            }
                        }
                    },
                    {
                        sequence_no: 236,
                        at_utc: '2026-06-08T20:09:16.557000+00:00',
                        status: 'llm_call_end',
                        stage: 'selected_workflow_execution',
                        workflow_stage_id: 'selected_workflow_execution',
                        call_id: 'llm-stable-123:attempt:1',
                        llm_exchange_id: 'llm-stable-123',
                        model: 'gpt-oss:20b',
                        provider: 'ollama',
                        duration_ms: 2671,
                        success: true,
                        llm_request_state: 'completed',
                        llm_request_prepared_at_utc: '2026-06-08T20:09:12.955000+00:00',
                        llm_request_sent_at_utc: '2026-06-08T20:09:13.100000+00:00',
                        llm_first_output_at_utc: '2026-06-08T20:09:16.557000+00:00',
                        llm_response_preview: {
                            text: 'STABLE-CALL-ID-RESPONSE',
                            char_count: 23
                        }
                    }
                ]
            }
        };

        const html = __testOnly_renderThinkingCardBodyHTML(request);
        expect(html).toContain('STABLE-CALL-ID-PROMPT');
        expect(html).toContain('STABLE-CALL-ID-RESPONSE');
        expect(html).toContain('Completed');
        expect(html).toContain('gpt-oss:20b (ollama)');
        expect(html).toContain('2671ms');
        const renderedRows = html.match(/data-thinking-llm-call-log-key=/g) || [];
        expect(renderedRows).toHaveLength(1);
    });

    test('offers archived detail loading when a live LLM row is missing prompt or response detail', () => {
        const request = {
            clientRequestId: 'req-live-llm-log-load-archive-from-row',
            thinkingCardMode: 'expert',
            latestProgress: {
                request_id: 'req-live-llm-log-load-archive-from-row',
                status: 'llm_call_end',
                stage: 'selected_workflow_execution',
                diagnostic_events: [
                    {
                        sequence_no: 301,
                        at_utc: '2026-06-08T20:10:16.557000+00:00',
                        status: 'llm_call_end',
                        stage: 'selected_workflow_execution',
                        workflow_stage_id: 'selected_workflow_execution',
                        call_id: 'llm-sparse-row:attempt:1',
                        llm_exchange_id: 'llm-sparse-row',
                        model: 'gpt-oss:20b',
                        provider: 'ollama',
                        duration_ms: 2671,
                        success: true,
                        llm_request_state: 'completed'
                    }
                ]
            }
        };

        const html = __testOnly_renderThinkingCardBodyHTML(request);
        expect(html).toContain('Missing exchange detail: response not recorded yet');
        expect(html).toContain('Load archived exchange details');
        expect(html).toContain('data-thinking-action="llm-call-log-toggle"');
    });

    test('renders each LLM interaction with timestamp, model and exact prompt/response (JVNAUTOSCI-2385)', () => {
        const entriesHtml = __testOnly_renderThinkingLlmCallLogEntriesHTML([
            {
                sequence_no: 1,
                stage: 'workflow_dispatch',
                call_type: 'llm.generate',
                model: 'gpt-5.4-mini',
                provider: 'openai',
                at_utc: '2026-06-01T03:04:05.123456+00:00',
                duration_ms: 842,
                prompt: { text: 'EXACT-PROMPT-TEXT-ALPHA', is_truncated: false },
                response: { text: 'EXACT-RESPONSE-TEXT-BETA', is_truncated: false }
            }
        ]);

        expect(entriesHtml).toContain('gpt-5.4-mini');
        expect(entriesHtml).toContain('EXACT-PROMPT-TEXT-ALPHA');
        expect(entriesHtml).toContain('EXACT-RESPONSE-TEXT-BETA');
        expect(entriesHtml).toContain('data-thinking-llm-call-at-utc="2026-06-01T03:04:05.123456+00:00"');
        expect(entriesHtml).toContain('data-thinking-llm-call-model="gpt-5.4-mini"');
        // Timestamp is rendered in the summary header (seconds precision present).
        expect(entriesHtml).toMatch(/\d{2}:\d{2}:\d{2}\.\d{3}/);
    });

    test('renders archived per-call usage and requested-to-effective lineage', () => {
        const entriesHtml = __testOnly_renderThinkingLlmCallLogEntriesHTML([
            {
                call_id: 'call-with-cost-1',
                sequence_no: 1,
                stage: 'plain_response',
                call_type: 'adaptive_turn_model_call',
                provider: 'openai',
                model: 'gpt-effective',
                requested_model: 'gpt-requested',
                selected_model: 'gpt-selected',
                effective_model: 'gpt-effective',
                model_identity_source: 'provider_response',
                usage: {
                    status: 'reported',
                    input_tokens: 1000,
                    output_tokens: 250,
                    total_tokens: 1250
                },
                prompt: { text: 'Prompt', is_truncated: false },
                response: { text: 'Response', is_truncated: false }
            }
        ]);

        expect(entriesHtml).toContain('1,000 input');
        expect(entriesHtml).toContain('250 output');
        expect(entriesHtml).toContain('Model lineage: requested gpt-requested · selected gpt-selected · effective gpt-effective');
    });

    test('does not present a selected model as provider-effective without provider evidence', () => {
        const entriesHtml = __testOnly_renderThinkingLlmCallLogEntriesHTML([
            {
                stage: 'workflow_dispatch',
                call_type: 'live_llm_call',
                model: 'gpt-selected',
                requested_model: 'gpt-requested',
                selected_model: 'gpt-selected',
                effective_model: 'gpt-selected',
                model_identity_source: '',
                prompt: { text: 'Prompt', is_truncated: false },
                response: { text: 'Response', is_truncated: false }
            }
        ]);

        expect(entriesHtml).toContain('Model lineage: requested gpt-requested · selected gpt-selected');
        expect(entriesHtml).not.toContain('effective gpt-selected');
    });

    test('marks a truncated LLM exchange so the exact-text expectation is visible (JVNAUTOSCI-2385)', () => {
        const entriesHtml = __testOnly_renderThinkingLlmCallLogEntriesHTML([
            {
                sequence_no: 2,
                stage: 'tool_use',
                call_type: 'llm.generate',
                model: 'llama-3.3-70b',
                at_utc: '2026-06-01T03:05:06.000000+00:00',
                prompt: { text: 'partial prompt', is_truncated: true },
                response: { text: 'partial response', is_truncated: true }
            }
        ]);

        expect(entriesHtml).toContain('Prompt (14 chars, truncated)');
        expect(entriesHtml).toContain('Response (truncated)');
    });

    test('labels auxiliary quick-reply UI LLM exchanges distinctly from workflow calls', () => {
        const entriesHtml = __testOnly_renderThinkingLlmCallLogEntriesHTML([
            {
                sequence_no: 3,
                source: 'mongo.turn_execution_records.execution.aux_llm_calls',
                stage: 'buttonify',
                workflow_stage_id: 'buttonify',
                call_type: 'workflow_llm_call',
                model: 'gpt-oss:20b',
                provider: 'ollama',
                at_utc: '2026-06-07T20:03:11.000000+00:00',
                prompt: { text: 'Build quick replies.', is_truncated: false },
                response: { text: '["Proceed"]', is_truncated: false }
            },
            {
                sequence_no: 4,
                source: 'mongo.turn_execution_records.execution.llm_calls',
                stage: 'workflow_dispatch',
                call_type: 'llm.generate',
                model: 'gpt-5-mini',
                provider: 'openai',
                at_utc: '2026-06-07T20:03:12.000000+00:00',
                prompt: { text: 'Select a workflow.', is_truncated: false },
                response: { text: '#V#arxiv_paper_representation_workflow', is_truncated: false }
            }
        ]);

        expect(entriesHtml).toContain('Auxiliary UI quick replies');
        expect(entriesHtml).toContain('Workflow LLM');
        expect(entriesHtml).toContain('Buttonify');
        expect(entriesHtml).toContain('Workflow dispatch');
    });

    test('renders loaded full LLM call log entries and load-more control', () => {
        const request = {
            clientRequestId: 'req-llm-log-loaded',
            thinkingCardMode: 'debug',
            latestProgress: {
                request_id: 'req-llm-log-loaded',
                status: 'completed',
                stage: 'completed'
            },
            thinkingLlmCallLog: {
                loading: false,
                loaded: true,
                error: '',
                entries: [
                    {
                        sequence_no: 1,
                        stage: 'workflow_dispatch',
                        call_type: 'llm.generate',
                        model: 'gpt-5-mini',
                        provider: 'openai',
                        duration_ms: 120,
                        prompt: {
                            text: 'Select workflow for this turn.',
                            char_count: 30,
                            is_truncated: false
                        },
                        response: {
                            text: '#V#tool_calling_workflow',
                            char_count: 24,
                            is_truncated: false
                        }
                    }
                ],
                totalCount: 2,
                nextOffset: 1,
                hasMore: true,
                requestId: 'req-llm-log-loaded'
            }
        };

        const html = __testOnly_renderThinkingCardBodyHTML(request);
        expect(html).toContain('Refresh full LLM call log');
        expect(html).toContain('Load more');
        expect(html).toContain('Select workflow for this turn.');
        expect(html).toContain('#V#tool_calling_workflow');
    });

    test('renders expected-outcome and selector stages with context-lineage diagnostics', () => {
        const request = {
            clientRequestId: 'req-1888',
            thinkingCardMode: 'debug',
            promptRaw: 'What papers of mine do you know about?',
            latestProgress: {
                status: 'llm_call_start',
                stage: 'selector_decision',
                phase: 'selector_decision',
                model: 'gpt-5-mini',
                provider: 'openai',
                llm_request_state: 'sent',
                llm_request: {
                    prompt: {
                        text: 'Select the best workflow for this grounded authorship question.',
                        char_count: 61
                    },
                    context_summary: {
                        message_count: 4,
                        leading_system_message_count: 2,
                        role_counts: { system: 2, user: 1, assistant: 1 },
                        total_content_chars: 220
                    },
                    context_lineage: {
                        base_context_source: 'augmented_context',
                        insertion_strategy: 'after_leading_system',
                        stage_added_message_count: 1,
                        stage_added_messages: [
                            { role: 'system', preview: 'Expected answer contract for this turn:' }
                        ],
                        base_context_summary: {
                            message_count: 3,
                            role_counts: { system: 1, user: 1, assistant: 1 },
                            total_content_chars: 180
                        },
                        stage_context_summary: {
                            message_count: 4,
                            role_counts: { system: 2, user: 1, assistant: 1 },
                            total_content_chars: 220
                        }
                    },
                    context_message_count: 4
                }
            },
            workflowSelection: {
                selected_workflow_id: '#V#chat_assistant_workflow',
                selected_workflow_name: 'Chat assistant workflow',
                selector_verdict: 'direct_response',
                selector_source: 'selector',
                workflow_match_count: 0,
                workflow_candidate_count: 2
            },
            workflowRoutingDiagnostics: {
                schema_version: 'workflow_routing_diagnostics.v1',
                selected_workflow_id: '#V#chat_assistant_workflow',
                selector: {
                    prompt_id: '#V#workflow_selector_prompt',
                    requested_prompt_ids: ['#V#workflow_selector_prompt'],
                    prompt: {
                        text: 'Select the best workflow for this grounded authorship question.',
                        char_count: 61
                    },
                    candidate_list: {
                        text: '- #V#chat_assistant_workflow\n- #V#scholarly_paper_representation_workflow',
                        char_count: 78
                    },
                    response: { text: '#V#chat_assistant_workflow', char_count: 25 }
                }
            },
            workflowStagePath: {
                path: [
                    { stage_id: 'expected_outcome_inference', stage_label: 'Infer expected outcome' },
                    { stage_id: 'selector_preparation', stage_label: 'Prepare selector context' },
                    { stage_id: 'selector_decision', stage_label: 'Select workflow' }
                ]
            },
            stageDiagnostics: [
                {
                    stage_id: 'expected_outcome_inference',
                    diagnostics: {
                        stage_id: 'expected_outcome_inference',
                        stage_label: 'Infer expected outcome',
                        latest_result_summary: 'Grounded authorship answer contract captured',
                        latest_llm_exchange: {
                            entry_type: 'live_llm_request',
                            prompt_preview: {
                                text: 'Infer what would count as a grounded answer to the user.',
                                char_count: 58
                            },
                            response_preview: {
                                text: 'Only list papers that can be justified as authored by the user; prefer explicit uncertainty to unsupported inclusion.',
                                char_count: 116
                            }
                        }
                    }
                },
                {
                    stage_id: 'selector_preparation',
                    diagnostics: {
                        stage_id: 'selector_preparation',
                        stage_label: 'Prepare selector context',
                        latest_llm_exchange: {
                            entry_type: 'workflow_selector_prompt',
                            prompt_id: '#V#workflow_selector_prompt',
                            requested_prompt_ids: ['#V#workflow_selector_prompt'],
                            prompt_preview: {
                                text: 'Select the best workflow for this grounded authorship question.',
                                char_count: 61
                            },
                            candidate_list_preview: {
                                text: '- #V#chat_assistant_workflow\n- #V#scholarly_paper_representation_workflow',
                                char_count: 78
                            },
                            context_lineage: {
                                base_context_source: 'augmented_context',
                                stage_added_message_count: 1
                            }
                        }
                    }
                }
            ]
        };

        const diagnosticsPayload = __testOnly_buildThinkingDiagnosticsPayload(request);
        expect(diagnosticsPayload.stage_diagnostics).toEqual(expect.arrayContaining([
            expect.objectContaining({
                stage_id: 'selector_decision',
                diagnostics: expect.objectContaining({
                    llm_context_lineage: expect.objectContaining({
                        base_context_source: 'augmented_context',
                        stage_added_message_count: 1
                    })
                })
            })
        ]));

        const html = __testOnly_renderThinkingCardBodyHTML(request);
        expect(html).toContain('Infer expected outcome');
        expect(html).toContain('Prepare selector context');
        expect(html).toContain('Select workflow');
        expect(html).toContain('Context lineage');
        expect(html).toContain('Base context source: Augmented context');
        expect(html).toContain('Expected answer contract for this turn:');
    });

    test('separates default, expert, and debug thinking-card detail modes', () => {
        const createModeRequest = (mode) => ({
            thinkingCardMode: mode,
            clientRequestId: 'req-modes',
            promptRaw: 'Find the relevant workflow and explain the route.',
            latestProgress: {
                status: 'llm_call_start',
                phase: 'selector_decision',
                stage: 'selector_decision',
                selected_workflow_id: '#V#tool_calling_workflow',
                selected_workflow_name: 'Tool calling workflow',
                workflow_selector_verdict: 'tool_seeking',
                workflow_selector_source: 'selector',
                workflow_match_count: 1,
                workflow_candidate_count: 2,
                model: 'gpt-5-mini',
                provider: 'openai',
                fallback_attempt_no: 2,
                fallback_candidate_count: 3,
                llm_request_state: 'sent',
                llm_request: {
                    prompt: {
                        text: 'Select a workflow using represented workflow metadata.',
                        char_count: 54
                    },
                    context_summary: {
                        message_count: 4,
                        total_content_chars: 320
                    },
                    context_lineage: {
                        base_context_source: 'augmented_context',
                        stage_added_message_count: 1
                    }
                }
            },
            workflowStagePath: {
                path: [
                    { stage_id: 'workflow_discovery', stage_label: 'Workflow discovery' },
                    { stage_id: 'selector_decision', stage_label: 'Select workflow' }
                ]
            },
            workflowDiscovery: {
                match_count: 1,
                candidate_count: 2,
                candidates: [
                    {
                        concept_id: '#V#tool_calling_workflow',
                        name: 'Tool calling workflow',
                        relevance_score: 0.92
                    }
                ],
                matches: [
                    {
                        concept_id: '#V#tool_calling_workflow',
                        name: 'Tool calling workflow'
                    }
                ]
            }
        });

        const defaultHtml = __testOnly_renderThinkingCardBodyHTML(createModeRequest('default'));
        const defaultContainer = document.createElement('div');
        defaultContainer.innerHTML = defaultHtml;
        expect(defaultHtml).toContain('thinking-card-synopsis');
        expect(defaultHtml).toContain('Objective');
        expect(defaultHtml).toContain('LLM input');
        expect(defaultContainer.textContent).toContain('Selected Tool calling workflow');
        expect(defaultHtml).not.toContain('Stage id');
        expect(defaultHtml).not.toContain('Prepared prompt preview');
        expect(defaultHtml).not.toContain('Context lineage');

        const expertHtml = __testOnly_renderThinkingCardBodyHTML(createModeRequest('expert'));
        expect(expertHtml).toContain('Selected workflow');
        expect(expertHtml).toContain('Selector verdict');
        expect(expertHtml).toContain('LLM model');
        expect(expertHtml).toContain('Fallback attempt');
        expect(expertHtml).toContain('Workflow candidates');
        expect(expertHtml).not.toContain('Prepared prompt preview');
        expect(expertHtml).not.toContain('Context lineage');
        expect(expertHtml).not.toContain('LLM provider');

        const debugHtml = __testOnly_renderThinkingCardBodyHTML(createModeRequest('debug'));
        expect(debugHtml).toContain('Stage id');
        expect(debugHtml).toContain('Prepared prompt preview');
        expect(debugHtml).toContain('Context lineage');
        expect(debugHtml).toContain('LLM provider');
    });

    test('renders LLM timing baselines only when enough observations exist', () => {
        const baseRequest = {
            thinkingCardMode: 'expert',
            clientRequestId: 'req-timing',
            latestProgress: {
                status: 'completed',
                phase: 'completed',
                stage: 'completed'
            },
            timingBreakdown: {
                llm_calls_by_stage_model: [
                    {
                        stage: 'selector_decision',
                        model: 'gpt-baseline',
                        provider: 'openai',
                        call_count: 1,
                        duration_ms: 420,
                        historical_observation_count: 5,
                        historical_mean_duration_ms: 250,
                        historical_stddev_duration_ms: 40,
                        duration_deviation_classification: 'slower_than_usual'
                    }
                ]
            }
        };

        const html = __testOnly_renderThinkingCardBodyHTML(baseRequest);
        expect(html).toContain('LLM timing');
        expect(html).toContain('gpt-baseline');
        expect(html).toContain('usual');
        expect(html).toContain('slower than usual');

        const sparseHtml = __testOnly_renderThinkingCardBodyHTML({
            ...baseRequest,
            timingBreakdown: {
                llm_calls_by_stage_model: [
                    {
                        stage: 'selector_decision',
                        model: 'gpt-baseline',
                        provider: 'openai',
                        call_count: 1,
                        duration_ms: 420,
                        historical_observation_count: 2,
                        historical_mean_duration_ms: 250
                    }
                ]
            }
        });
        expect(sparseHtml).toContain('LLM timing');
        expect(sparseHtml).toContain('gpt-baseline');
        expect(sparseHtml).not.toContain('usual');
    });

    test('renders compact slowest-span timing without exposing raw payload fields', () => {
        const request = {
            thinkingCardMode: 'default',
            clientRequestId: 'req-timing-spans',
            latestProgress: {
                status: 'completed',
                phase: 'response_finalising',
                stage: 'response_finalising'
            },
            timingSummary: {
                schema_version: 'turn_timing_summary.v1',
                span_count: 3,
                stored_span_count: 3,
                dropped_span_count: 0,
                summary: {
                    elapsed_ms: 61000,
                    phase_elapsed_ms: 12000,
                    operation_elapsed_ms: 49000,
                    llm_elapsed_ms: 42000,
                    tool_elapsed_ms: 5000
                },
                slowest_spans: [
                    {
                        span_id: 'llm-selector',
                        stage_id: 'workflow_routing',
                        operation_kind: 'llm_call',
                        operation_name: 'gpt-5-mini',
                        duration_ms: 42000,
                        status: 'success',
                        provider: 'openai',
                        model: 'gpt-5-mini',
                        prompt_id: '#V#workflow_selector_prompt',
                        prompt_text: 'raw prompt body should stay hidden'
                    }
                ]
            },
            timingBreakdown: {
                schema_version: 'conversation_turn_timing_breakdown.v1',
                slowest_spans: [
                    {
                        span_id: 'llm-selector',
                        stage_id: 'workflow_routing',
                        operation_kind: 'llm_call',
                        operation_name: 'gpt-5-mini',
                        duration_ms: 42000,
                        status: 'success',
                        provider: 'openai',
                        model: 'gpt-5-mini',
                        prompt_id: '#V#workflow_selector_prompt',
                        prompt_text: 'raw prompt body should stay hidden'
                    },
                    {
                        span_id: 'tool-progress',
                        stage_id: 'tool_execute',
                        operation_kind: 'tool_call',
                        operation_name: 'turn_execution_get_live_progress',
                        duration_ms: 5000,
                        status: 'success',
                        arguments: { request_id: 'private request id should stay hidden' },
                        result: 'private tool result should stay hidden'
                    },
                    {
                        span_id: 'response-finalising',
                        stage_id: 'response_finalising',
                        operation_kind: 'response_transformation',
                        operation_name: 'presenter_final_answer',
                        duration_ms: 3000,
                        status: 'success',
                        email_body: 'private email body should stay hidden'
                    }
                ],
                operation_totals: [
                    {
                        operation_kind: 'llm_call',
                        operation_name: 'gpt-5-mini',
                        span_count: 1,
                        duration_ms: 42000
                    },
                    {
                        operation_kind: 'tool_call',
                        operation_name: 'turn_execution_get_live_progress',
                        span_count: 1,
                        duration_ms: 5000
                    },
                    {
                        operation_kind: 'response_transformation',
                        operation_name: 'presenter_final_answer',
                        span_count: 1,
                        duration_ms: 3000
                    }
                ],
                model_prompt_summary: [
                    {
                        stage_id: 'workflow_routing',
                        provider: 'openai',
                        model: 'gpt-5-mini',
                        prompt_id: '#V#workflow_selector_prompt',
                        call_count: 1,
                        success_count: 1,
                        failure_count: 0,
                        duration_ms: 42000,
                        first_output_latency_ms: {
                            mean_ms: 900
                        }
                    }
                ]
            }
        };

        const defaultHtml = __testOnly_renderThinkingCardBodyHTML(request);
        expect(defaultHtml).toContain('Slowest timing spans');
        expect(defaultHtml).toContain('Workflow routing');
        expect(defaultHtml).toContain('Llm call / gpt-5-mini');
        expect(defaultHtml).toContain('42000 ms');
        expect(defaultHtml).toContain('openai/gpt-5-mini');
        expect(defaultHtml).not.toContain('#V#workflow_selector_prompt');

        const expertHtml = __testOnly_renderThinkingCardBodyHTML({
            ...request,
            thinkingCardMode: 'expert'
        });
        expect(expertHtml).toContain('Slowest spans');
        expect(expertHtml).toContain('Tool execute');
        expect(expertHtml).toContain('Response finalising');
        expect(expertHtml).toContain('turn_execution_get_live_progress');
        expect(expertHtml).toContain('presenter_final_answer');
        expect(expertHtml).toContain('Operation totals');
        expect(expertHtml).toContain('Model/prompt timing');
        expect(expertHtml).toContain('#V#workflow_selector_prompt');
        expect(expertHtml).toContain('first output avg 900 ms');

        expect(expertHtml).not.toContain('raw prompt body should stay hidden');
        expect(expertHtml).not.toContain('private request id should stay hidden');
        expect(expertHtml).not.toContain('private tool result should stay hidden');
        expect(expertHtml).not.toContain('private email body should stay hidden');

        const diagnosticsPayload = __testOnly_buildThinkingDiagnosticsPayload(request);
        expect(diagnosticsPayload.timing_summary.slowest_spans).toHaveLength(1);
        expect(diagnosticsPayload.timing_breakdown.slowest_spans).toHaveLength(3);
        expect(diagnosticsPayload.timing_breakdown.operation_totals).toHaveLength(3);
        expect(diagnosticsPayload.timing_breakdown.model_prompt_summary).toHaveLength(1);
        const exportedJson = JSON.stringify(diagnosticsPayload);
        expect(exportedJson).not.toContain('raw prompt body should stay hidden');
        expect(exportedJson).not.toContain('private request id should stay hidden');
        expect(exportedJson).not.toContain('private tool result should stay hidden');
        expect(exportedJson).not.toContain('private email body should stay hidden');
    });

    test('renders live timing summary slowest spans when no archived breakdown is loaded', () => {
        const html = __testOnly_renderThinkingCardBodyHTML({
            thinkingCardMode: 'default',
            latestProgress: {
                status: 'heartbeat',
                phase: 'response_finalising',
                stage: 'response_finalising',
                timing_summary: {
                    schema_version: 'turn_timing_summary.v1',
                    span_count: 1,
                    stored_span_count: 1,
                    dropped_span_count: 0,
                    slowest_spans: [
                        {
                            stage_id: 'response_finalising',
                            operation_kind: 'chat_history_persistence',
                            operation_name: 'persist_assistant_message',
                            duration_ms: 1800,
                            status: 'success'
                        }
                    ]
                }
            }
        });

        expect(html).toContain('Slowest timing span');
        expect(html).toContain('Response finalising');
        expect(html).toContain('Chat history persistence / persist_assistant_message');
        expect(html).toContain('1800 ms');
    });

    test('builds a canonical progress view model from explicit turn state', () => {
        const viewModel = __testOnly_buildThinkingCardProgressViewModel({
            latestProgress: {
                thinking_card_view_model: {
                    objective_summary: 'Find represented papers connected to the authenticated user.',
                    object_or_target_summary: 'Represented paper and author memory.',
                    route_summary: 'Answer from Vontology profile memory.',
                    evidence_context_summary: 'Using represented papers, author links, and recent conversation context.',
                    current_activity: 'Preparing the grounded paper answer.',
                    llm_input_lifecycle: {
                        state: 'sent',
                        prompt_preview: {
                            text: 'Summarise the represented papers connected to the current user.'
                        },
                        context_message_count: 5,
                        tool_definition_count: 2,
                        model: 'gpt-5-mini'
                    },
                    wait_state: {
                        state: 'waiting',
                        label: 'Waiting for model output'
                    },
                    confirmation_requirement: 'No external action will be taken without confirmation.',
                    missing_telemetry: ['No model output has been reported yet.']
                }
            }
        });

        expect(viewModel).toEqual(expect.objectContaining({
            schema_version: 'thinking_card_progress_view_model.v1',
            source_authority: 'explicit_turn_state',
            objective_summary: 'Find represented papers connected to the authenticated user.',
            object_or_target_summary: 'Represented paper and author memory.',
            route_summary: 'Answer from Vontology profile memory.',
            confirmation_requirement: 'No external action will be taken without confirmation.',
            missing_telemetry: ['No model output has been reported yet.']
        }));
        expect(viewModel.llm_input_lifecycle).toEqual(expect.objectContaining({
            state: 'sent',
            model: 'gpt-5-mini',
            context_message_count: 5,
            tool_definition_count: 2
        }));
    });

    test('shows retained turn-level backup credential use in debug LLM input details', () => {
        const request = __testOnly_buildRetainedThinkingCardRequestFromDebugData(
            'turn-backup-credential',
            {
                timestamp: '2026-09-03T16:12:00Z',
                llm_interaction: {
                    requested_model: 'gpt-5.6-luna',
                    calls: [
                        {
                            model: 'gpt-5.6-luna',
                            provider: 'openai',
                            transport: {
                                credential_source: 'backup',
                                credential_failover_used: true,
                                primary_credential_failure_kind: 'quota_exhausted'
                            }
                        },
                        {
                            model: 'gpt-5.6-luna',
                            provider: 'openai',
                            transport: {
                                credential_source: 'primary',
                                credential_failover_used: false
                            }
                        }
                    ]
                },
                turn_execution_diagnostics: {
                    request_id: 'req-backup-credential',
                    latest_progress: {
                        status: 'completed',
                        stage: 'completed',
                        progress_view_model: {
                            llm_input_lifecycle: {
                                state: 'completed',
                                model: 'gpt-5.6-luna',
                                provider: 'openai'
                            }
                        }
                    }
                }
            }
        );
        request.thinkingCardMode = 'debug';

        const html = __testOnly_renderThinkingCardBodyHTML(request);
        expect(request.thinkingCredentialFailoverUsed).toBe(true);
        expect(html).toContain(
            'Model: gpt-5.6-luna · Provider: openai · Class: premium · Backup key used in turn'
        );
        expect(html).not.toContain('Credential: backup key');
        expect(html).not.toContain('quota_exhausted');
    });

    test('retains premium backup-key provenance on the immediately completed card', () => {
        const request = {
            clientRequestId: 'req-immediate-backup',
            resultTurnId: 'turn-immediate-backup',
            thinkingCardMode: 'debug',
            latestProgress: {
                status: 'completed',
                stage: 'completed',
                progress_view_model: {
                    llm_input_lifecycle: {
                        state: 'completed',
                        model: 'gpt-5.6-luna',
                        provider: 'openai'
                    }
                }
            }
        };
        const debugData = {
            timestamp: '2026-09-03T16:13:00Z',
            llm_interaction: {
                requested_model: 'gpt-5.6-luna',
                calls: [{
                    model: 'gpt-5.6-luna',
                    provider: 'openai',
                    transport: {
                        credential_source: 'backup',
                        credential_failover_used: true
                    }
                }]
            }
        };

        expect(__testOnly_syncThinkingCredentialProvenanceFromDebugData(
            request,
            request.resultTurnId,
            debugData
        )).toBe('backup');
        const snapshot = __testOnly_createThinkingCardHistorySnapshot(request);
        const html = __testOnly_renderThinkingCardBodyHTML(snapshot);

        expect(snapshot.thinkingCredentialSource).toBe('backup');
        expect(snapshot.thinkingCredentialFailoverUsed).toBe(true);
        expect(html).toContain('Class: premium');
        expect(html).toContain('Backup key used in turn');
        expect(html).not.toContain('Credential: backup key');
    });

    test('keeps exact lifecycle credential distinct from backup use elsewhere in the turn', () => {
        const request = {
            thinkingCardMode: 'debug',
            latestProgress: {
                status: 'completed',
                stage: 'completed',
                progress_view_model: {
                    llm_input_lifecycle: {
                        state: 'completed',
                        model: 'gemini-2.5-pro',
                        provider: 'gemini',
                        credential_source: 'primary'
                    }
                }
            }
        };
        expect(__testOnly_syncThinkingCredentialProvenanceFromDebugData(
            request,
            'turn-multiple-credentials',
            {
                llm_interaction: {
                    requested_model: 'gemini-2.5-pro',
                    calls: [
                        {
                            model: 'gpt-5.6-luna',
                            provider: 'openai',
                            transport: {
                                credential_source: 'backup',
                                credential_failover_used: true
                            }
                        },
                        {
                            model: 'gemini-2.5-pro',
                            provider: 'gemini',
                            transport: {
                                credential_source: 'primary',
                                credential_failover_used: false
                            }
                        }
                    ]
                }
            }
        )).toBe('backup');

        const html = __testOnly_renderThinkingCardBodyHTML(request);

        expect(html).toContain('Provider: gemini');
        expect(html).toContain('Class: premium');
        expect(html).toContain('Credential: primary key');
        expect(html).toContain('Backup key used in turn');
        expect(html).not.toContain('Credential: backup key');
    });

    test('keeps local model fallback distinct from premium credential backup', () => {
        const html = __testOnly_renderThinkingCardBodyHTML({
            thinkingCardMode: 'debug',
            latestProgress: {
                status: 'sent',
                stage: 'plain_response',
                progress_view_model: {
                    llm_input_lifecycle: {
                        state: 'sent',
                        model: 'gemma4:26b',
                        provider: 'ollama',
                        fallback_attempt_no: 2,
                        fallback_candidate_count: 2
                    }
                }
            }
        });

        expect(html).toContain('Provider: ollama');
        expect(html).toContain('Fallback 2 of 2');
        expect(html).not.toContain('Class: premium');
        expect(html).not.toContain('Credential:');
    });

    test('does not render an unrecognised credential-source value', () => {
        const html = __testOnly_renderThinkingCardBodyHTML({
            thinkingCardMode: 'debug',
            latestProgress: {
                status: 'completed',
                stage: 'completed',
                progress_view_model: {
                    llm_input_lifecycle: {
                        state: 'completed',
                        model: 'gpt-5.6-luna',
                        provider: 'openai',
                        credential_source: 'sk-must-not-render'
                    }
                }
            }
        });

        expect(html).not.toContain('Credential:');
        expect(html).not.toContain('sk-must-not-render');
    });

    test('renders default paper-memory synopsis without foregrounding debug noise', () => {
        const request = {
            clientRequestId: 'req-paper-default',
            promptRaw: 'what papers of mine do you know about?',
            latestProgress: {
                status: 'llm_call_start',
                phase: 'workflow_dispatch_prepare',
                stage: 'workflow_dispatch_prepare',
                objective_summary: 'Looking for represented papers connected to the current user.',
                working_object_summary: 'Represented paper, author, and project memory.',
                evidence_context_summary: 'Using Vontology profile memory and recent conversation context.',
                confirmation_requirement: 'No external action will be taken without confirmation.',
                selected_workflow_id: '#V#scholarly_paper_representation_workflow',
                selected_workflow_name: 'Scholarly paper representation workflow',
                workflow_selector_verdict: 'rag_selected',
                workflow_selector_source: 'selector',
                model: 'gpt-5-mini',
                provider: 'openai',
                llm_request_state: 'sent',
                llm_request: {
                    prompt: {
                        text: 'Answer with represented paper records and cite uncertainty.'
                    },
                    context_summary: {
                        message_count: 4,
                        total_content_chars: 900
                    }
                }
            },
            workflowStagePath: {
                path: [
                    { stage_id: 'workflow_dispatch_prepare', stage_label: 'Workflow dispatch preparation' }
                ]
            }
        };

        const html = __testOnly_renderThinkingCardBodyHTML(request);
        const container = document.createElement('div');
        container.innerHTML = html;
        const text = container.textContent;

        expect(html).toContain('thinking-card-synopsis');
        expect(text).toContain('Looking for represented papers connected to the current user.');
        expect(text).toContain('Represented paper, author, and project memory.');
        expect(text).toContain('Scholarly paper representation workflow');
        expect(text).toContain('Using Vontology profile memory and recent conversation context.');
        expect(text).toContain('LLM input sent; waiting for model output');
        expect(text).toContain('Answer with represented paper records and cite uncertainty.');
        expect(text).toContain('No external action will be taken without confirmation.');
        expect(html).not.toContain('data-thinking-diagnostic-key');
        expect(html).not.toContain('Stage id');
        expect(html).not.toContain('LLM provider');
        expect(html).not.toContain('openai');
        expect(html).not.toContain('req-paper-default');
    });

    test('renders default conference-planning synopsis with constraints and confirmation boundary', () => {
        const html = __testOnly_renderThinkingCardBodyHTML({
            promptRaw: 'help me plan what to do before the ICML deadline',
            latestProgress: {
                status: 'llm_request_prepared',
                phase: 'workflow_dispatch_prepare',
                stage: 'workflow_dispatch_prepare',
                objective_summary: 'Identify the conference-planning objective and next actions.',
                target_summary: 'ICML deadline, submission tasks, collaborators, and planning constraints.',
                route_summary: 'Draft a planning response from represented commitments and conversation context.',
                evidence_summary: 'Checking represented commitments, papers, deadline notes, and recent turns.',
                confirmation_requirement: 'Any booking, submission, or message would require confirmation first.',
                model: 'gpt-5-mini',
                llm_request_state: 'prepared',
                llm_request: {
                    prompt: {
                        text: 'Draft a conference-planning response and flag actions requiring approval.'
                    },
                    context_message_count: 6,
                    tool_count: 3
                }
            }
        });
        const container = document.createElement('div');
        container.innerHTML = html;
        const text = container.textContent;

        expect(text).toContain('Identify the conference-planning objective and next actions.');
        expect(text).toContain('ICML deadline, submission tasks, collaborators, and planning constraints.');
        expect(text).toContain('Checking represented commitments, papers, deadline notes, and recent turns.');
        expect(text).toContain('Any booking, submission, or message would require confirmation first.');
        expect(text).toContain('LLM input prepared');
        expect(text).toContain('Draft a conference-planning response and flag actions requiring approval.');
        expect(html).not.toContain('{');
        expect(html).not.toContain('workflow_dispatch_prepare');
    });

    test('shows missing live telemetry as an explicit default synopsis gap', () => {
        const html = __testOnly_renderThinkingCardBodyHTML({
            promptRaw: 'tell me about the current user',
            latestProgress: {
                status: 'heartbeat',
                phase: 'workflow_dispatch_prepare',
                stage: 'workflow_dispatch_prepare',
                phase_label: 'Preparing workflow dispatch',
                liveness_state: 'waiting'
            }
        });

        const container = document.createElement('div');
        container.innerHTML = html;
        expect(container.textContent).toContain('Telemetry gap');
        expect(container.textContent).toContain('Prepared LLM input has not been reported for the current stage yet.');
        expect(container.textContent).toContain('Waiting at Preparing workflow dispatch');
    });

    test('default synopsis separates the submitted prompt from the active operational step', () => {
        const html = __testOnly_renderThinkingCardBodyHTML({
            promptRaw: 'Summarise that paper',
            latestProgress: {
                status: 'pending',
                phase: 'context_build',
                phase_label: 'Building context',
                goal_label: 'Represent https://arxiv.org/abs/2511.18958',
                subtask: 'organisation concept lookup',
                liveness_state: 'waiting'
            }
        });

        const container = document.createElement('div');
        container.innerHTML = html;
        const text = container.textContent;

        expect(text).toContain('Objective');
        expect(text).toContain('User request: "Summarise that paper"');
        expect(text).toContain('Working on');
        expect(text).toContain('Represent https://arxiv.org/abs/2511.18958');
        expect(text).toContain('Current activity');
        expect(text).toContain('organisation concept lookup');
        expect(text).toContain('Wait state');
        expect(text).toContain('Waiting at Building context');
    });

    test('default synopsis omits Working on only when it repeats Objective', () => {
        const duplicateHtml = __testOnly_renderThinkingCardBodyHTML({
            latestProgress: {
                thinking_card_view_model: {
                    objective_summary: 'Represent the first three candidatures',
                    object_or_target_summary: '  represent   the first three candidatures  '
                }
            }
        });
        const wrappedDuplicateHtml = __testOnly_renderThinkingCardBodyHTML({
            latestProgress: {
                thinking_card_view_model: {
                    objective_summary: 'User request: "Represent the first three candidatures"',
                    object_or_target_summary: 'represent the first three candidatures'
                }
            }
        });
        const distinctHtml = __testOnly_renderThinkingCardBodyHTML({
            latestProgress: {
                thinking_card_view_model: {
                    objective_summary: 'Represent the first three candidatures',
                    object_or_target_summary: 'Read and reconcile the uploaded workbook rows'
                }
            }
        });

        const duplicateContainer = document.createElement('div');
        duplicateContainer.innerHTML = duplicateHtml;
        const wrappedDuplicateContainer = document.createElement('div');
        wrappedDuplicateContainer.innerHTML = wrappedDuplicateHtml;
        const distinctContainer = document.createElement('div');
        distinctContainer.innerHTML = distinctHtml;

        expect(duplicateContainer.textContent).toContain('Objective');
        expect(duplicateContainer.textContent).not.toContain('Working on');
        expect(wrappedDuplicateContainer.textContent).toContain('Objective');
        expect(wrappedDuplicateContainer.textContent).not.toContain('Working on');
        expect(distinctContainer.textContent).toContain('Working on');
        expect(distinctContainer.textContent).toContain('Read and reconcile the uploaded workbook rows');
    });

    test('copies progress view model in thinking and keyboard diagnostic exports', () => {
        const request = {
            clientRequestId: 'req-view-model-export',
            thinkingCardMode: 'expert',
            promptRaw: 'which route are you using?',
            latestProgress: {
                objective_summary: 'Explain the selected answer route.',
                selected_workflow_id: '#V#tool_calling_workflow',
                selected_workflow_name: 'Tool calling workflow',
                llm_request_state: 'sent',
                llm_request: {
                    prompt: { text: 'Explain route provenance.' },
                    context_message_count: 2
                }
            }
        };

        const diagnosticsPayload = __testOnly_buildThinkingDiagnosticsPayload(request);
        expect(diagnosticsPayload.progress_view_model).toEqual(expect.objectContaining({
            schema_version: 'thinking_card_progress_view_model.v1',
            objective_summary: 'Explain the selected answer route.',
            source_authority: 'derived_from_live_telemetry'
        }));
        expect(diagnosticsPayload.progress_view_model.llm_input_lifecycle).toEqual(
            expect.objectContaining({
                state: 'sent',
                prompt_preview: expect.objectContaining({ text: 'Explain route provenance.' })
            })
        );

        __testOnly_setThinkingCardRequests(request, null);
        const exportPayload = __testOnly_buildDiagnosticsExportRequestPayload();
        expect(exportPayload.thinking_card_mode).toBe('expert');
        expect(exportPayload.thinking_card_progress_view_model).toEqual(
            expect.objectContaining({
                schema_version: 'thinking_card_progress_view_model.v1',
                objective_summary: 'Explain the selected answer route.'
            })
        );
    });

    test('renders preserved stage diagnostics when workflow stage path is absent', () => {
        const html = __testOnly_renderThinkingCardBodyHTML({
            thinkingCardMode: 'debug',
            latestProgress: {
                status: 'heartbeat',
                stage: 'response_finalising'
            },
            stageDiagnostics: [
                {
                    stage_id: 'context_build',
                    label: 'Build context',
                    detail: 'Initialising request context',
                    state: 'success',
                    diagnostics: {
                        stage_id: 'context_build',
                        stage_label: 'Build context',
                        stage_event_count: 2,
                        latest_status: 'thinking'
                    }
                },
                {
                    stage_id: 'response_finalising',
                    label: 'Finalising response',
                    detail: 'Persisting conversation history',
                    state: 'pending',
                    diagnostics: {
                        stage_id: 'response_finalising',
                        stage_label: 'Finalising response',
                        stage_event_count: 1,
                        latest_status: 'heartbeat'
                    }
                }
            ]
        });

        expect(html).toContain('Build context');
        expect(html).toContain('Initialising request context');
        expect(html).toContain('Finalising response');
        expect(html).toContain('Persisting conversation history');
    });

    test('renders canonical workflow stages with selected workflow details', () => {
        const html = __testOnly_renderThinkingCardBodyHTML({
            thinkingCardMode: 'debug',
            workflowStagePath: {
                path: [
                    { stage_id: 'workflow_discovery', stage_label: 'Workflow discovery' },
                    { stage_id: 'workflow_dispatch', stage_label: 'Workflow dispatch' },
                    { stage_id: 'tool_plan', stage_label: 'Plan tool calls' }
                ]
            },
            workflowDiscovery: {
                match_count: 1,
                matches: [
                    {
                        concept_id: '#V#tool_calling_workflow',
                        name: 'Tool calling workflow'
                    }
                ]
            },
            latestProgress: {
                phase: 'workflow_dispatch',
                selected_workflow_id: '#V#tool_calling_workflow',
                selected_workflow_name: 'Tool calling workflow',
                workflow_selector_verdict: 'tool_seeking',
                workflow_selector_source: 'selector'
            }
        });

        const container = document.createElement('div');
        container.innerHTML = html;
        expect(html).toContain('Workflow discovery');
        expect(container.textContent).toContain('Found Tool calling workflow');
        expect(html).toContain('Tool calling workflow (#V#tool_calling_workflow)');
        expect(html).toContain('Workflow dispatch');
        expect(container.textContent).toContain('Selected Tool calling workflow');
        expect(html).toContain('Source: Selector');
        expect(html).toContain('thinking-card-concept-link');
        expect(html).toContain('data-concept-id="#V#tool_calling_workflow"');
        expect(html).toContain('Plan tool calls');
    });

    test('renders workflow dispatch preparation with object-centred pre-dispatch detail', () => {
        const html = __testOnly_renderThinkingCardBodyHTML({
            thinkingCardMode: 'debug',
            workflowStagePath: {
                path: [
                    { stage_id: 'workflow_dispatch_prepare', stage_label: 'Workflow dispatch preparation' }
                ]
            },
            workflowDiscovery: {
                match_count: 1,
                matches: [
                    {
                        concept_id: '#V#tool_calling_workflow',
                        name: 'Tool calling workflow'
                    }
                ]
            },
            stageDiagnostics: [
                {
                    stage_id: 'workflow_dispatch_prepare',
                    stage_label: 'Workflow dispatch preparation',
                    selected_workflow_id: '#V#tool_calling_workflow',
                    selected_workflow_name: 'Tool calling workflow',
                    pre_dispatch: {
                        step_count: 2,
                        completed_step_count: 2,
                        failed_step_count: 0,
                        total_duration_ms: 19,
                        slowest_step_label: 'Load workflow contract',
                        slowest_step_duration_ms: 12,
                        steps: [
                            {
                                step_id: 'load_contract',
                                step_label: 'Load workflow contract',
                                result_summary: 'Loaded the launch contract from workflow metadata.',
                                status: 'completed',
                                duration_ms: 12
                            },
                            {
                                step_id: 'launchability_probe',
                                step_label: 'Evaluate launch requirements for Tool calling workflow',
                                result_summary: 'All launch requirements satisfied.',
                                status: 'completed',
                                duration_ms: 7
                            }
                        ]
                    }
                }
            ],
            latestProgress: {
                phase: 'workflow_dispatch_prepare',
                selected_workflow_id: '#V#tool_calling_workflow',
                selected_workflow_name: 'Tool calling workflow'
            }
        });

        expect(html).toContain('Workflow dispatch preparation');
        expect(html).toContain('Preparing Tool calling workflow (#V#tool_calling_workflow) for dispatch');
        expect(html).toContain('All launch requirements satisfied.');
        expect(html).toContain('Pre-dispatch checks');
        expect(html).toContain('Load workflow contract');
        expect(html).not.toContain('No recorded LLM input/output');
    });

    test('default thinking card surfaces workflow-stage task steps', () => {
        const html = __testOnly_renderThinkingCardBodyHTML({
            thinkingCardMode: 'default',
            promptRaw: 'Represent recent papers from a mailbox profile.',
            workflowStagePath: {
                path: [
                    { stage_id: 'workflow_dispatch_prepare', stage_label: 'Workflow dispatch preparation' },
                    { stage_id: 'tool_plan', stage_label: 'Tool-call planning' }
                ]
            },
            workflowDiscovery: {
                match_count: 1,
                matches: [
                    {
                        concept_id: '#V#tool_calling_workflow',
                        name: 'Tool calling workflow'
                    }
                ]
            },
            stageDiagnostics: [
                {
                    stage_id: 'workflow_dispatch_prepare',
                    stage_label: 'Workflow dispatch preparation',
                    selected_workflow_id: '#V#tool_calling_workflow',
                    selected_workflow_name: 'Tool calling workflow',
                    latest_subtask: 'Load workflow launch contract'
                },
                {
                    stage_id: 'tool_plan',
                    stage_label: 'Tool-call planning',
                    selected_workflow_id: '#V#tool_calling_workflow',
                    selected_workflow_name: 'Tool calling workflow',
                    latest_workflow_task: 'fetch_concept',
                    tool_execution: {
                        planned_count: 2
                    }
                }
            ],
            latestProgress: {
                phase: 'tool_plan',
                selected_workflow_id: '#V#tool_calling_workflow',
                selected_workflow_name: 'Tool calling workflow'
            }
        });

        const container = document.createElement('div');
        container.innerHTML = html;

        expect(html).toContain('thinking-card-synopsis');
        expect(container.textContent).toContain('Workflow dispatch preparation');
        expect(container.textContent).toContain('Load workflow launch contract');
        expect(container.textContent).toContain('Tool-call planning');
        expect(container.textContent).toContain('fetch_concept');
        expect(html).not.toContain('Stage id');
        expect(html).not.toContain('Pre-dispatch checks');
    });

    test('renders tool planning against the selected workflow instead of generic mechanism text', () => {
        const html = __testOnly_renderThinkingCardBodyHTML({
            thinkingCardMode: 'debug',
            workflowStagePath: {
                path: [
                    { stage_id: 'tool_plan', stage_label: 'Tool-call planning' }
                ]
            },
            workflowDiscovery: {
                match_count: 1,
                matches: [
                    {
                        concept_id: '#V#tool_calling_workflow',
                        name: 'Tool calling workflow'
                    }
                ]
            },
            stageDiagnostics: [
                {
                    stage_id: 'tool_plan',
                    stage_label: 'Tool-call planning',
                    latest_workflow_task: 'fetch_concept',
                    selected_workflow_id: '#V#tool_calling_workflow',
                    selected_workflow_name: 'Tool calling workflow',
                    tool_execution: {
                        planned_count: 2,
                        started_count: 0,
                        executed_count: 0,
                        invocation_count: 0,
                        successful_invocation_count: 0,
                        failed_invocation_count: 0,
                        blocked_invocation_count: 0,
                        zero_tools_executed: false,
                        failure_codes: []
                    }
                }
            ],
            latestProgress: {
                phase: 'tool_plan',
                selected_workflow_id: '#V#tool_calling_workflow',
                selected_workflow_name: 'Tool calling workflow'
            }
        });

        expect(html).toContain('Planning 2 tool calls for Tool calling workflow (#V#tool_calling_workflow) · fetch_concept');
        expect(html).toContain('Planned tool calls');
        expect(html).not.toContain('No recorded LLM input/output');
    });

    test('renders screen and narration backfill stages with source-aware summaries', () => {
        const html = __testOnly_renderThinkingCardBodyHTML({
            thinkingCardMode: 'debug',
            workflowStagePath: {
                path: [
                    { stage_id: 'screen_backfill', stage_label: 'Screen backfill' },
                    { stage_id: 'narration', stage_label: 'Narration rendering' }
                ]
            },
            stageDiagnostics: [
                {
                    stage_id: 'screen_backfill',
                    stage_label: 'Screen backfill',
                    response_transformation: {
                        status: 'fallback_success',
                        source_path: 'response_text_plus_follow_up_summary',
                        latency_ms: 44,
                        model_id: 'gpt-4.1-mini',
                        input_summary: {
                            needs_backfill: true,
                            tool_message_count: 3
                        },
                        output_summary: {
                            applied: true,
                            presenter_format: 'screen_backfill_from_response_with_operational_summary_v1'
                        }
                    }
                },
                {
                    stage_id: 'narration',
                    stage_label: 'Narration rendering',
                    response_transformation: {
                        status: 'fallback_success',
                        source_path: 'screen_text_fallback',
                        latency_ms: 18,
                        model_id: 'gpt-4.1-mini',
                        input_summary: {
                            needs_backfill: true,
                            tool_message_count: 3
                        },
                        output_summary: {
                            applied: true,
                            presenter_format: 'narration_fallback_v1'
                        }
                    }
                }
            ],
            latestProgress: {
                phase: 'narration'
            }
        });

        expect(html).toContain('Preparing the on-screen response from the drafted reply and follow-up summary');
        expect(html).toContain('Preparing spoken narration from the prepared screen response');
        expect(html).toContain('Presenter format');
        expect(html).toContain('screen_backfill_from_response_with_operational_summary_v1');
        expect(html).toContain('narration_fallback_v1');
    });

    test('renders postcondition critic and completion gate with unresolved outcome detail', () => {
        const html = __testOnly_renderThinkingCardBodyHTML({
            thinkingCardMode: 'debug',
            workflowStagePath: {
                path: [
                    { stage_id: 'postcondition_critic', stage_label: 'Postcondition critic' },
                    { stage_id: 'completion_gate', stage_label: 'Completion gate' }
                ]
            },
            stageDiagnostics: [
                {
                    stage_id: 'postcondition_critic',
                    stage_label: 'Postcondition critic',
                    critic_verdict: {
                        workflow_id: '#V#kb_mutation_postcondition_critic_workflow',
                        has_unresolved_checks: true,
                        unresolved_check_count: 2,
                        summary: {
                            verified_count: 1,
                            not_verified_count: 1,
                            inconclusive_count: 1,
                            error_count: 0
                        }
                    }
                },
                {
                    stage_id: 'completion_gate',
                    stage_label: 'Completion gate',
                    completion_gate: {
                        decision: 'follow_up_required',
                        decision_reason: 'required_effects_unresolved',
                        requires_follow_up: true,
                        safe_to_claim_completion: false,
                        blocking_effect_ids: ['effect_tool_execution_1'],
                        blocking_failure_codes: ['tool_execution_required_but_not_observed']
                    }
                }
            ],
            latestProgress: {
                phase: 'completion_gate'
            }
        });

        expect(html).toContain('Found 2 unresolved postcondition checks');
        expect(html).toContain('Follow-up is still required · 1 blocking effect');
        expect(html).toContain('Blocking effects');
        expect(html).toContain('effect_tool_execution_1');
        expect(html).toContain('tool_execution_required_but_not_observed');
    });

    test('explains discovery-to-dispatch routing when selector chooses a workflow after no direct match', () => {
        const html = __testOnly_renderThinkingCardBodyHTML({
            thinkingCardMode: 'debug',
            workflowStagePath: {
                path: [
                    { stage_id: 'workflow_discovery', stage_label: 'Workflow discovery' },
                    { stage_id: 'workflow_dispatch', stage_label: 'Workflow dispatch' },
                    { stage_id: 'tool_execute', stage_label: 'Execute tool calls' }
                ]
            },
            workflowDiscovery: {
                match_count: 0,
                candidate_count: 0,
                matches: []
            },
            latestProgress: {
                phase: 'workflow_dispatch',
                selected_workflow_id: '#V#tool_calling_workflow',
                selected_workflow_name: 'Tool calling workflow',
                workflow_selector_verdict: 'tool_seeking',
                workflow_selector_source: 'selector'
            }
        });

        expect(html).toContain('No direct workflow match found; routed via selector to <button');
        expect(html).toContain('Tool calling workflow (#V#tool_calling_workflow)');
        expect(html).toContain('Routing rationale');
        expect(html).toContain('Dispatch outcome');
        expect(html).toContain('Tool seeking');
        expect(html).not.toContain('thinking-card-tool-status failure');
    });

    test('renders preserved earlier stage summaries even when latest progress is only finalising', () => {
        const html = __testOnly_renderThinkingCardBodyHTML({
            thinkingCardMode: 'debug',
            workflowStagePath: {
                path: [
                    { stage_id: 'context_build', stage_label: 'Build context' },
                    { stage_id: 'workflow_discovery', stage_label: 'Workflow discovery' },
                    { stage_id: 'response_finalising', stage_label: 'Finalising response' }
                ]
            },
            workflowDiscovery: {
                match_count: 0,
                matches: []
            },
            stageDiagnostics: [
                {
                    stage_id: 'context_build',
                    stage_label: 'Build context',
                    event_count: 1,
                    latest_status: 'thinking',
                    latest_result_summary: 'Resolving session scope and chat history.'
                },
                {
                    stage_id: 'workflow_discovery',
                    stage_label: 'Workflow discovery',
                    event_count: 1,
                    latest_status: 'thinking',
                    latest_result_summary: 'Searching applicable workflows for the turn.'
                },
                {
                    stage_id: 'response_finalising',
                    stage_label: 'Finalising response',
                    event_count: 52,
                    latest_status: 'heartbeat',
                    latest_result_summary: 'Assembling the final response payload.'
                }
            ],
            latestProgress: {
                phase: 'response_finalising',
                status: 'heartbeat',
                result_summary: 'Assembling the final response payload.'
            }
        });

        expect(html).toContain('Build context');
        expect(html).toContain('Resolving session scope and chat history.');
        expect(html).toContain('Workflow discovery');
        expect(html).toContain('No direct workflow match found');
        expect(html).toContain('Finalising response');
        expect(html).toContain('Assembling the final response payload.');
    });

    test('prioritises live selected workflow execution over finalising progress', () => {
        const html = __testOnly_renderThinkingCardBodyHTML({
            thinkingCardMode: 'expert',
            workflowStagePath: {
                path: [
                    { stage_id: 'response_finalising', stage_label: 'Finalising response' }
                ]
            },
            workflowDiscovery: {
                match_count: 1,
                matches: [
                    {
                        concept_id: '#V#mail_identity_lookup_workflow',
                        name: 'Mail identity lookup workflow'
                    }
                ]
            },
            stageDiagnostics: [
                {
                    stage_id: 'response_finalising',
                    stage_label: 'Finalising response',
                    latest_status: 'heartbeat',
                    latest_result_summary: 'Assembling the final response payload.'
                }
            ],
            latestProgress: {
                phase: 'response_finalising',
                status: 'heartbeat',
                result_summary: 'Assembling the final response payload.',
                selected_workflow_execution: {
                    schema_version: 'selected_workflow_execution.v1',
                    selected_workflow_id: '#V#mail_identity_lookup_workflow',
                    event_count: 3,
                    latest_event: {
                        status: 'workflow_step_start',
                        event_kind: 'workflow_step_start',
                        workflow_id: '#V#mail_identity_lookup_workflow',
                        selected_workflow_id: '#V#mail_identity_lookup_workflow',
                        state_id: 'fetch_mail_identities',
                        action_id: 'fetch_concept'
                    },
                    events: [
                        {
                            status: 'workflow_execution_selected',
                            event_kind: 'workflow_execution_selected',
                            workflow_id: '#V#mail_identity_lookup_workflow',
                            selected_workflow_id: '#V#mail_identity_lookup_workflow'
                        },
                        {
                            status: 'workflow_execution_start',
                            event_kind: 'workflow_execution_start',
                            workflow_id: '#V#mail_identity_lookup_workflow',
                            selected_workflow_id: '#V#mail_identity_lookup_workflow'
                        },
                        {
                            status: 'workflow_step_start',
                            event_kind: 'workflow_step_start',
                            workflow_id: '#V#mail_identity_lookup_workflow',
                            selected_workflow_id: '#V#mail_identity_lookup_workflow',
                            state_id: 'fetch_mail_identities',
                            action_id: 'fetch_concept'
                        }
                    ]
                }
            }
        });

        const container = document.createElement('div');
        container.innerHTML = html;
        const text = container.textContent || '';

        expect(text).toContain('Selected workflow execution');
        expect(text).toContain('Mail identity lookup workflow (#V#mail_identity_lookup_workflow)');
        expect(text).toContain('Running Fetch concept');
        expect(text).toContain('Finalising response');
        expect(text.indexOf('Selected workflow execution')).toBeLessThan(
            text.indexOf('Finalising response')
        );
        expect(html).toContain('Workflow execution events');
    });

    test('surfaces interpretable execution path and progress meaning for selected-workflow turns', () => {
        const html = __testOnly_renderThinkingCardBodyHTML({
            thinkingCardMode: 'expert',
            workflowStagePath: {
                path: [
                    { stage_id: 'workflow_dispatch_prepare', stage_label: 'Workflow dispatch preparation' },
                    { stage_id: 'response_finalising', stage_label: 'Finalising response' }
                ]
            },
            latestProgress: {
                phase: 'response_finalising',
                stage: 'response_finalising',
                stage_label: 'Finalising response',
                selected_workflow_id: '#V#mail_identity_lookup_workflow',
                selected_workflow_name: 'Mail identity lookup workflow',
                result_summary: 'Assembling the final response payload.'
            }
        });

        const container = document.createElement('div');
        container.innerHTML = html;
        const text = container.textContent || '';

        expect(text).toContain('Execution path');
        expect(text).toContain('Selected workflow: Mail identity lookup workflow (#V#mail_identity_lookup_workflow)');
        expect(text).toContain('Progress meaning');
        expect(text).toContain('Finalising response after Workflow dispatch preparation');
    });

    test('renders workflow-authored progress facts by thinking-card mode', () => {
        const request = {
            workflowStagePath: {
                path: [
                    { stage_id: 'selected_workflow_execution', stage_label: 'Selected workflow execution' }
                ]
            },
            latestProgress: {
                phase: 'selected_workflow_execution',
                stage: 'selected_workflow_execution',
                selected_workflow_id: '#V#research_triage_workflow',
                selected_workflow_name: 'Research triage workflow',
                selected_workflow_execution: {
                    schema_version: 'selected_workflow_execution.v1',
                    selected_workflow_id: '#V#research_triage_workflow',
                    selected_workflow_name: 'Research triage workflow',
                    event_count: 1,
                    latest_event: {
                        status: 'workflow_step_complete',
                        event_kind: 'workflow_step_complete',
                        workflow_id: '#V#research_triage_workflow',
                        selected_workflow_id: '#V#research_triage_workflow',
                        state_id: 'read_message',
                        action_id: 'gmail_read',
                        effect_status: 'succeeded',
                        semantic_effect: false,
                        progress_facts: [
                            {
                                schema_version: 'workflow_progress_projection.v1',
                                fact_id: 'email_subject',
                                label: 'Email subject',
                                status: 'available',
                                present: true,
                                redacted: false,
                                truncated: false,
                                value: 'Research digest: arXiv attention paper',
                                visibility: 'default',
                                source_path: 'context.email.subject',
                                resolved_path: 'context.email.subject',
                                contract_id: '#V#email_subject_progress_fact'
                            },
                            {
                                schema_version: 'workflow_progress_projection.v1',
                                fact_id: 'paper_concept',
                                label: 'Paper concept',
                                status: 'available',
                                present: true,
                                redacted: false,
                                truncated: false,
                                value: '#V#paper_attention_is_all_you_need',
                                visibility: 'expert',
                                source_path: 'action_outputs.paper.concept_id'
                            },
                            {
                                schema_version: 'workflow_progress_projection.v1',
                                fact_id: 'sender_email',
                                label: 'Sender email',
                                status: 'redacted',
                                present: true,
                                redacted: true,
                                reason_code: 'redaction_policy_missing',
                                visibility: 'expert',
                                source_path: 'context.email.sender'
                            }
                        ]
                    },
                    events: [
                        {
                            status: 'workflow_step_complete',
                            event_kind: 'workflow_step_complete',
                            workflow_id: '#V#research_triage_workflow',
                            selected_workflow_id: '#V#research_triage_workflow',
                            state_id: 'read_message',
                            action_id: 'gmail_read'
                        }
                    ]
                }
            }
        };

        const defaultContainer = document.createElement('div');
        defaultContainer.innerHTML = __testOnly_renderThinkingCardBodyHTML({
            ...request,
            thinkingCardMode: 'default'
        });
        const defaultText = defaultContainer.textContent || '';
        expect(defaultText).toContain('Email subject: Research digest: arXiv attention paper');
        expect(defaultText).toContain('Read-only workflow');
        expect(defaultText).not.toContain('Paper concept');
        expect(defaultText).not.toContain('Sender email');

        const expertContainer = document.createElement('div');
        expertContainer.innerHTML = __testOnly_renderThinkingCardBodyHTML({
            ...request,
            thinkingCardMode: 'expert'
        });
        const expertText = expertContainer.textContent || '';
        expect(expertText).toContain('Projected progress facts');
        expect(expertText).toContain('Paper concept: #V#paper_attention_is_all_you_need');
        expect(expertText).toContain('Sender email: redacted');

        const debugContainer = document.createElement('div');
        debugContainer.innerHTML = __testOnly_renderThinkingCardBodyHTML({
            ...request,
            thinkingCardMode: 'debug'
        });
        const debugText = debugContainer.textContent || '';
        expect(debugText).toContain('source: context.email.subject');
        expect(debugText).toContain('contract: #V#email_subject_progress_fact');
        expect(debugText).toContain('reason: redaction_policy_missing');
    });

    test('renders a represented workflow failure boundary and typed next action', () => {
        const html = __testOnly_renderThinkingCardBodyHTML({
            thinkingCardMode: 'default',
            latestProgress: {
                phase: 'adaptive_research',
                stage: 'adaptive_research',
                selected_workflow_execution: {
                    schema_version: 'selected_workflow_execution.v1',
                    selected_workflow_id: '#V#student_research_description_workflow',
                    selected_workflow_name: 'Student research description workflow',
                    event_count: 2,
                    latest_event: {
                        status: 'workflow_execution_failed',
                        event_kind: 'workflow_execution_failed',
                        workflow_id: '#V#student_research_description_workflow',
                        selected_workflow_id: '#V#student_research_description_workflow',
                        selected_workflow_name: 'Student research description workflow',
                        state_id: '#V#workflow_step_student_research_description_workflow_extract_attachment',
                        action_id: 'extract_pdf_text',
                        action_status: 'failed',
                        action_outcome: 'failure',
                        error: 'The attached PDF could not be read.',
                        effect_status: 'failed',
                        semantic_effect: true,
                        changed: false,
                        next_action: 'Inspect workflow instance',
                        progress_facts: [
                            {
                                schema_version: 'workflow_progress_projection.v1',
                                fact_id: 'attachment_name',
                                label: 'Attachment',
                                status: 'available',
                                present: true,
                                visibility: 'default',
                                value: 'research-description.pdf'
                            }
                        ]
                    },
                    events: []
                }
            }
        });

        const container = document.createElement('div');
        container.innerHTML = html;
        const text = container.textContent || '';

        expect(text).toContain('Failed Student research description workflow');
        expect(text).toContain('Extract attachment');
        expect(text).toContain('The attached PDF could not be read.');
        expect(text).toContain('Effect failed');
        expect(text).toContain('Next: Inspect workflow instance');
        expect(text).toContain('Attachment: research-description.pdf');
        expect(text).not.toContain('Requested effect completed');
    });

    test('renders a represented step concept as its workflow-local human label', () => {
        const html = __testOnly_renderThinkingCardBodyHTML({
            thinkingCardMode: 'default',
            latestProgress: {
                status: 'completed',
                selected_workflow_execution: {
                    schema_version: 'selected_workflow_execution.v1',
                    selected_workflow_id: '#V#operational_marker_absence_probe_workflow',
                    selected_workflow_name: 'Operational Marker Absence Probe Workflow',
                    event_count: 2,
                    latest_event: {
                        status: 'workflow_execution_complete',
                        event_kind: 'workflow_execution_complete',
                        workflow_id: '#V#operational_marker_absence_probe_workflow',
                        selected_workflow_id: '#V#operational_marker_absence_probe_workflow',
                        selected_workflow_name: 'Operational Marker Absence Probe Workflow',
                        state_id: '#V#workflow_step_operational_marker_absence_probe_workflow_project_probe_result',
                        action_id: 'workflow_control.context_project',
                        action_status: 'success',
                        action_outcome: 'success'
                    },
                    events: []
                }
            }
        });

        const container = document.createElement('div');
        container.innerHTML = html;
        const text = container.textContent || '';

        expect(text).toContain('Last step: Project probe result');
        expect(text).not.toContain('Last step: Workflow control.context project');
        expect(text).not.toContain('#V#workflow step');

        for (const mode of ['expert', 'debug']) {
            const technicalContainer = document.createElement('div');
            technicalContainer.innerHTML = __testOnly_renderThinkingCardBodyHTML({
                thinkingCardMode: mode,
                latestProgress: {
                    status: 'completed',
                    selected_workflow_execution: {
                        schema_version: 'selected_workflow_execution.v1',
                        selected_workflow_id: '#V#operational_marker_absence_probe_workflow',
                        selected_workflow_name: 'Operational Marker Absence Probe Workflow',
                        event_count: 2,
                        latest_event: {
                            status: 'workflow_execution_complete',
                            event_kind: 'workflow_execution_complete',
                            workflow_id: '#V#operational_marker_absence_probe_workflow',
                            selected_workflow_id: '#V#operational_marker_absence_probe_workflow',
                            state_id: '#V#workflow_step_operational_marker_absence_probe_workflow_project_probe_result',
                            action_id: 'workflow_control.context_project',
                            action_status: 'success',
                            action_outcome: 'success'
                        },
                        events: []
                    }
                }
            });
            const technicalText = technicalContainer.textContent || '';
            expect(technicalText).toContain('Latest state id');
            expect(technicalText).toContain('#V#workflow_step_operational_marker_absence_probe_workflow_project_probe_result');
            expect(technicalText).toContain('Latest action id');
            expect(technicalText).toContain('workflow_control.context_project');
        }
    });

    test('surfaces interpretable execution path for general tool-use turns', () => {
        const html = __testOnly_renderThinkingCardBodyHTML({
            thinkingCardMode: 'expert',
            workflowStagePath: {
                path: [
                    { stage_id: 'tool_execute', stage_label: 'Applying actions' }
                ]
            },
            latestProgress: {
                phase: 'tool_execute',
                stage: 'tool_execute',
                stage_label: 'Applying actions',
                subtask: 'fetch concepts and verify identifiers',
                result_summary: 'Running tool pipeline for this turn.',
                tool_history: [
                    { tool: 'fetch_concept' },
                    { tool: 'task_get' }
                ]
            },
        });

        const container = document.createElement('div');
        container.innerHTML = html;
        const text = container.textContent || '';

        expect(text).toContain('Execution path');
        expect(text).toContain('General tool use: Fetch concept, Task get');
        expect(text).toContain('Progress meaning');
        expect(text).toContain('Running tool pipeline for this turn.');
    });

    test('renders a useful fallback progress row for chat-only turns with no workflow path', () => {
        const html = __testOnly_renderThinkingCardBodyHTML({
            thinkingCardMode: 'default',
            latestProgress: {
                phase: 'context_build',
                stage: 'context_build',
                phase_label: 'Understanding request',
                result_summary: 'Resolving context for a direct chat response.'
            }
        });

        const container = document.createElement('div');
        container.innerHTML = html;
        const text = container.textContent || '';

        expect(text).toContain('Execution path');
        expect(text).toContain('Direct chat response');
        expect(text).toContain('Understanding request');
        expect(text).toContain('Resolving context for a direct chat response.');
    });

    test('preserves selected custom workflow identity through finalising render stages', () => {
        const html = __testOnly_renderThinkingCardBodyHTML({
            thinkingCardMode: 'debug',
            workflowStagePath: {
                workflow_id: '#V#chat_narration_workflow',
                workflow_id_source: 'mapped_stage_consensus',
                path: [
                    { stage_id: 'workflow_dispatch_prepare', stage_label: 'Workflow dispatch preparation' },
                    { stage_id: 'screen_backfill', stage_label: 'Screen backfill' },
                    { stage_id: 'narration', stage_label: 'Narration rendering' },
                    { stage_id: 'response_finalising', stage_label: 'Finalising response' }
                ]
            },
            workflowDiscovery: {
                match_count: 1,
                matches: [
                    {
                        concept_id: '#V#arxiv_paper_representation_workflow',
                        name: 'Arxiv paper representation workflow'
                    }
                ]
            },
            workflowSelection: {
                selected_workflow_id: '#V#arxiv_paper_representation_workflow',
                selector_verdict: 'rag_selected',
                selector_source: 'selector'
            },
            workflowRoutingDiagnostics: {
                schema_version: 'workflow_routing_diagnostics.v1',
                selected_workflow_id: '#V#arxiv_paper_representation_workflow',
                dispatch: {
                    selected_execution_mode: 'custom_workflow',
                    dispatch_workflow_id: '#V#arxiv_paper_representation_workflow',
                    dispatch_terminal_status: 'completed'
                }
            },
            stageDiagnostics: [
                {
                    stage_id: 'workflow_dispatch_prepare',
                    stage_label: 'Workflow dispatch preparation',
                    latest_result_summary: 'Preparing workflow dispatch',
                    latest_subtask: 'Load workflow launch contract'
                },
                {
                    stage_id: 'screen_backfill',
                    stage_label: 'Screen backfill',
                    latest_result_summary: 'Preparing workflow dispatch',
                    response_transformation: {
                        status: 'fallback_success',
                        source_path: 'response_text',
                        output_summary: {
                            applied: true,
                            presenter_format: 'screen_backfill_from_response_with_operational_summary_v1'
                        }
                    }
                },
                {
                    stage_id: 'narration',
                    stage_label: 'Narration rendering',
                    latest_result_summary: 'Preparing workflow dispatch',
                    response_transformation: {
                        status: 'fallback_success',
                        source_path: 'screen_text_fallback',
                        output_summary: {
                            applied: true,
                            presenter_format: 'narration_fallback_v1'
                        }
                    }
                },
                {
                    stage_id: 'response_finalising',
                    stage_label: 'Finalising response',
                    latest_result_summary: 'Assembling the final response payload.'
                }
            ],
            latestProgress: {
                phase: 'response_finalising',
                status: 'heartbeat',
                result_summary: 'Assembling the final response payload.'
            }
        });

        expect(html).toContain(
            'Preparing Arxiv paper representation workflow (#V#arxiv_paper_representation_workflow) for dispatch'
        );
        expect(html).toContain(
            'Preparing the on-screen response from the drafted reply · Workflow: Arxiv paper representation workflow (#V#arxiv_paper_representation_workflow)'
        );
        expect(html).toContain(
            'Preparing spoken narration from the prepared screen response · Workflow: Arxiv paper representation workflow (#V#arxiv_paper_representation_workflow)'
        );
        expect(html).toContain('Routing rationale');
        expect(html).not.toContain('Preparing workflow dispatch</summary>');
    });

    test('dispatches concept selection from thinking card workflow links', () => {
        document.body.innerHTML = '<div id="thinkingCardDetailTest"></div>';
        const onSelect = jest.fn();
        document.addEventListener('von:selectConceptById', onSelect);

        const container = document.getElementById('thinkingCardDetailTest');
        container.innerHTML = __testOnly_renderThinkingCardBodyHTML({
            workflowStagePath: {
                path: [
                    { stage_id: 'workflow_dispatch', stage_label: 'Workflow dispatch' }
                ]
            },
            latestProgress: {
                phase: 'workflow_dispatch',
                selected_workflow_id: '#V#chat_assistant_workflow',
                selected_workflow_name: 'Chat assistant workflow'
            }
        });
        __testOnly_bindConceptSelectionClicks(container, {
            selector: '.thinking-card-concept-link',
            datasetKey: 'conceptLinkBound'
        });

        const button = container.querySelector('.thinking-card-concept-link');
        expect(button).toBeTruthy();
        expect(button.dataset.conceptId).toBe('#V#chat_assistant_workflow');

        button.dispatchEvent(new MouseEvent('click', { bubbles: true }));

        expect(onSelect).toHaveBeenCalledTimes(1);
        const eventArg = onSelect.mock.calls[0][0];
        expect(eventArg.detail.conceptId).toBe('#V#chat_assistant_workflow');
        expect(eventArg.detail.createConceptTab).toBe(true);

        document.removeEventListener('von:selectConceptById', onSelect);
    });

    test('renders explicit no-workflow-found state as a failure row', () => {
        const html = __testOnly_renderThinkingCardBodyHTML({
            thinkingCardMode: 'debug',
            workflowStagePath: {
                path: [
                    { stage_id: 'workflow_discovery', stage_label: 'Workflow discovery' }
                ]
            },
            workflowDiscovery: {
                match_count: 0,
                matches: []
            },
            latestProgress: {
                phase: 'workflow_discovery_complete'
            }
        });

        expect(html).toContain('Workflow discovery');
        expect(html).toContain('No direct workflow match found');
        expect(html).toContain('thinking-card-tool-status failure');
        expect(html).toContain('data-thinking-diagnostic-key="stage::workflow_discovery"');
    });

    test('renders workflow candidates as a successful discovery row when routing is excluded', () => {
        const html = __testOnly_renderThinkingCardBodyHTML({
            thinkingCardMode: 'debug',
            workflowStagePath: {
                path: [
                    { stage_id: 'workflow_discovery', stage_label: 'Workflow discovery' }
                ]
            },
            workflowDiscovery: {
                match_count: 0,
                candidate_count: 1,
                candidates: [
                    {
                        concept_id: '#V#scholarly_paper_representation_workflow',
                        name: 'Scholarly paper representation workflow'
                    }
                ]
            },
            latestProgress: {
                phase: 'workflow_discovery_complete'
            }
        });

        const container = document.createElement('div');
        container.innerHTML = html;
        expect(container.textContent).toContain('Found candidate Scholarly paper representation workflow');
        expect(html).toContain('Scholarly paper representation workflow (#V#scholarly_paper_representation_workflow)');
        expect(html).toContain('thinking-card-tool-status success');
    });

    test('renders workflow discovery search trace and rejection reasons in expandable diagnostics', () => {
        const html = __testOnly_renderThinkingCardBodyHTML({
            thinkingCardMode: 'debug',
            workflowStagePath: {
                path: [
                    { stage_id: 'workflow_discovery', stage_label: 'Workflow discovery' }
                ]
            },
            workflowDiscovery: {
                requested_query: 'Represent this uploaded paper',
                query: 'Represent this uploaded paper\nArtefact typing context: route_hint=scholarly',
                search_sources: ['semantic', 'vontology'],
                threshold: 0.7,
                search_time_ms: 44,
                timeout_budget_seconds: 3,
                budget_exhausted: true,
                budget_exhaustion_stage: 'semantic_search',
                budget_exhaustion_detail: 'semantic_search timed out after 3.000s during workflow discovery',
                match_count: 0,
                candidate_count: 1,
                candidates: [
                    {
                        concept_id: '#V#scholarly_paper_representation_workflow',
                        name: 'Scholarly paper representation workflow',
                        match_source: 'semantic',
                        relevance_score: 0.91,
                        routing_eligible: false,
                        routing_exclusion_reason: 'graph_incomplete',
                        is_executable: false,
                        executability_reason: 'graph_incomplete',
                        executability_detail: 'Missing terminal node.'
                    }
                ]
            },
            latestProgress: {
                phase: 'workflow_discovery_complete'
            }
        });

        expect(html).toContain('Requested search');
        expect(html).toContain('Executed search');
        expect(html).toContain('Represent this uploaded paper');
        expect(html).toContain('route_hint=scholarly');
        expect(html).toContain('semantic, vontology');
        expect(html).toContain('3.000 s');
        expect(html).toContain('Budget exhausted');
        expect(html).toContain('semantic_search');
        expect(html).toContain('Budget exhaustion detail');
        expect(html).toContain('Workflow candidates');
        expect(html).toContain('Routing excluded: Graph incomplete');
        expect(html).toContain('Missing terminal node.');
    });

    test('renders fallback activity rows as expandable diagnostics entries', () => {
        const html = __testOnly_renderThinkingCardBodyHTML({
            thinkingCardMode: 'debug',
            activityHistory: [{
                sequenceNo: 7,
                label: 'Tool call failed: fetch_concept',
                detail: 'Timeout while fetching',
                state: 'failure',
                status: 'tool_failed',
                stage: 'tool_execute',
                eventKind: 'tool_failed',
                groupCount: 1,
                model: 'gpt-test'
            }]
        });

        expect(html).toContain('Tool call failed: fetch_concept');
        expect(html).toContain('data-thinking-diagnostic-key="activity::7::tool_failed::tool_execute"');
        expect(html).toContain('Sequence');
        expect(html).toContain('Timeout while fetching');
    });

    test('renders workflow dispatch terminal failures as failure rows and preserves dispatch diagnostics in export', () => {
        const request = {
            thinkingCardMode: 'debug',
            workflowStagePath: {
                path: [
                    { stage_id: 'workflow_dispatch', stage_label: 'Workflow dispatch' }
                ]
            },
            latestProgress: {
                status: 'orchestrator_end',
                orchestrator_status: 'completed',
                phase: 'workflow_dispatch',
                selected_workflow_id: '#V#synthetic_workflow_regression_suite_workflow',
                selected_workflow_name: 'Synthetic workflow regression suite workflow',
                workflow_selector_verdict: 'rag_selected',
                workflow_selector_source: 'selector',
                workflow_match_count: 2,
                workflow_candidate_count: 5,
                result_summary: 'workflow_terminal:failed',
                workflow_routing_diagnostics: {
                    dispatch: {
                        dispatch_terminal_status: 'failed',
                        dispatch_terminal_failure_reason: 'metadata_validation_failed',
                        dispatch_terminal_failure_detail: 'metadata_read_context_key_missing:target_workflow_ids',
                        dispatch_terminal_unresolved_required_inputs: ['target_workflow_ids']
                    }
                }
            }
        };

        const html = __testOnly_renderThinkingCardBodyHTML(request);
        expect(html).toContain('Workflow dispatch');
        expect(html).toContain('thinking-card-tool-status failure');
        expect(html).toContain('Dispatch terminal status');
        expect(html).toContain('Metadata validation failed');
        expect(html).toContain('target_workflow_ids');

        const diagnosticsPayload = __testOnly_buildThinkingDiagnosticsPayload(request);
        expect(diagnosticsPayload.stage_diagnostics).toEqual([
            expect.objectContaining({
                stage_id: 'workflow_dispatch',
                state: 'failure',
                diagnostics: expect.objectContaining({
                    dispatch_terminal_status: 'failed',
                    dispatch_terminal_failure_reason: 'metadata_validation_failed',
                    dispatch_terminal_unresolved_required_inputs: ['target_workflow_ids']
                })
            })
        ]);
    });

    test('renders fallback latest-progress summary with selected workflow context', () => {
        const html = __testOnly_renderThinkingCardBodyHTML({
            latestProgress: {
                status: 'completed',
                stage: 'completed',
                stage_label: 'Complete',
                workflow_match_count: 0,
                workflow_candidate_count: 0,
                selected_workflow_id: '#V#tool_calling_workflow',
                selected_workflow_name: 'Tool calling workflow',
                workflow_selector_verdict: 'tool_seeking',
                workflow_selector_source: 'selector'
            }
        });

        expect(html).toContain('Complete');
        expect(html).toContain('No direct workflow match found; routed via selector to <button');
        expect(html).toContain('Tool calling workflow (#V#tool_calling_workflow)');
    });

    // JVNAUTOSCI-1441 regression: collapsible diagnostic rows must not put
    // interactive <button> elements inside <summary>, as that prevents the
    // native <details> toggle from working.
    test('collapsible diagnostic rows use plain text detail in summary instead of button HTML', () => {
        const html = __testOnly_renderThinkingCardBodyHTML({
            thinkingCardMode: 'debug',
            workflowStagePath: {
                path: [
                    { stage_id: 'workflow_discovery', stage_label: 'Workflow discovery' }
                ]
            },
            workflowDiscovery: {
                requested_query: 'Run scholarly workflow',
                query: 'Run scholarly workflow',
                match_count: 1,
                matches: [
                    {
                        concept_id: '#V#scholarly_paper_representation_workflow',
                        name: 'Scholarly paper representation workflow',
                        relevance_score: 0.95
                    }
                ]
            },
            latestProgress: {
                phase: 'workflow_discovery_complete'
            }
        });

        const container = document.createElement('div');
        container.innerHTML = html;

        const detailsRow = container.querySelector('details[data-thinking-diagnostic-key]');
        expect(detailsRow).toBeTruthy();

        const summary = detailsRow.querySelector('summary');
        expect(summary).toBeTruthy();

        // The summary must NOT contain any <button> elements — they block
        // the native <details> toggle behaviour.
        const buttonsInSummary = summary.querySelectorAll('button');
        expect(buttonsInSummary).toHaveLength(0);

        // The plain-text concept label should still appear in the summary.
        expect(summary.textContent).toContain('Scholarly paper representation workflow');
    });

    // JVNAUTOSCI-1441 regression: bindConceptSelectionClicks must not call
    // preventDefault when the click originates inside a <summary>/<details>.
    test('bindConceptSelectionClicks does not preventDefault for links inside a summary', () => {
        document.body.innerHTML = '<div id="diagnosticToggleTest"></div>';
        const container = document.getElementById('diagnosticToggleTest');
        container.innerHTML = `
            <details data-thinking-diagnostic-key="test">
                <summary>
                    <button type="button" class="concept-selection-link" data-concept-id="#V#test_concept">Test</button>
                </summary>
                <div>Diagnostic content</div>
            </details>`;

        __testOnly_bindConceptSelectionClicks(container, {
            selector: '.concept-selection-link',
            datasetKey: 'conceptLinkBound'
        });

        const button = container.querySelector('.concept-selection-link');
        const clickEvent = new MouseEvent('click', { bubbles: true, cancelable: true });
        button.dispatchEvent(clickEvent);

        // preventDefault must NOT have been called because the button lives
        // inside a <summary> — blocking it would prevent <details> toggle.
        expect(clickEvent.defaultPrevented).toBe(false);
    });
});

describe('thinking card meta telemetry', () => {
    beforeEach(() => {
        document.body.innerHTML = '<span id="thinkingCardMeta"></span><span id="thinkingCardStatusBadge"></span>';
    });

    test('hides tool counts when no tool execution is active', () => {
        const request = {
            thinkingStartedAtMs: Date.now() - 1000
        };
        __testOnly_updateThinkingCardMeta(request, {
            stage: 'workflow_dispatch',
            tool_calls_done: 0,
            tool_calls_cap: 8,
            last_activity_at_utc: '2026-03-06T22:39:48.399497Z'
        });

        expect(document.getElementById('thinkingCardMeta').textContent).not.toContain('0/8 tools');
    });

    test('shows tool counts once tool execution is active', () => {
        const request = {
            thinkingStartedAtMs: Date.now() - 1000
        };
        __testOnly_updateThinkingCardMeta(request, {
            stage: 'tool_execute',
            tool_calls_done: 1,
            tool_calls_cap: 8,
            last_activity_at_utc: '2026-03-06T22:39:48.399497Z'
        });

        expect(document.getElementById('thinkingCardMeta').textContent).toContain('1/8 tools');
    });

    test('shows model timing baseline when enough observations exist', () => {
        const request = {
            thinkingStartedAtMs: Date.now() - 1000,
            timingBreakdown: {
                llm_calls_by_stage_model: [
                    {
                        stage: 'selector_decision',
                        model: 'gpt-baseline',
                        duration_ms: 420,
                        historical_observation_count: 5,
                        historical_mean_duration_ms: 250,
                        historical_stddev_duration_ms: 40,
                        duration_deviation_classification: 'slower_than_usual'
                    }
                ]
            }
        };
        __testOnly_updateThinkingCardMeta(request, {
            stage: 'selector_decision',
            last_activity_at_utc: '2026-03-06T22:39:48.399497Z'
        });

        const text = document.getElementById('thinkingCardMeta').textContent;
        expect(text).toContain('gpt-baseline');
        expect(text).toContain('avg');
        expect(text).toContain('slower than usual');
    });

    test('suppresses model timing baseline when observations are sparse', () => {
        const request = {
            thinkingStartedAtMs: Date.now() - 1000,
            timingBreakdown: {
                llm_calls_by_stage_model: [
                    {
                        stage: 'selector_decision',
                        model: 'gpt-baseline',
                        duration_ms: 420,
                        historical_observation_count: 2,
                        historical_mean_duration_ms: 250
                    }
                ]
            }
        };
        __testOnly_updateThinkingCardMeta(request, {
            stage: 'selector_decision',
            last_activity_at_utc: '2026-03-06T22:39:48.399497Z'
        });

        const text = document.getElementById('thinkingCardMeta').textContent;
        expect(text).not.toContain('gpt-baseline');
        expect(text).not.toContain('avg');
    });
});

describe('thinking card toggle accessibility', () => {
    function seedActiveThinkingCardSession(
        sessionId = 'thinking-card-test-session',
        sessionName = 'Thinking card test session'
    ) {
        __testOnly_setSessionTabsCache([
            {
                session_id: sessionId,
                session_name: sessionName,
                message_count: 0,
                is_completed: false
            }
        ]);
        __testOnly_setActiveChatSession(sessionId, sessionName);
        __testOnly_setDisplayedHistorySession(sessionId);
    }

    beforeEach(() => {
        document.body.innerHTML = `
            <div id="scrollableField"></div>
            <div class="thinking-card-wrapper" id="thinkingCardWrapper" aria-hidden="true">
                <div class="thinking-card" role="status" aria-live="polite">
                    <div class="thinking-card-header" id="loadingIndicator" data-thinking-role="header">
                        <span class="thinking-card-phase loading-indicator-text" data-thinking-role="phase">Thinking...</span>
                        <span id="thinkingCardStatusBadge" class="thinking-card-status active" data-thinking-role="status" aria-hidden="true">Active</span>
                        <span class="thinking-card-meta" id="thinkingCardMeta" data-thinking-role="meta"></span>
                        <div class="thinking-card-mode-switch" role="group" aria-label="Thinking detail mode">
                            <button class="thinking-card-mode-button is-active" type="button" data-thinking-role="mode" data-thinking-mode="default" aria-hidden="true" aria-pressed="true">Default</button>
                            <button class="thinking-card-mode-button" type="button" data-thinking-role="mode" data-thinking-mode="expert" aria-hidden="true" aria-pressed="false">Expert</button>
                            <button class="thinking-card-mode-button" type="button" data-thinking-role="mode" data-thinking-mode="debug" aria-hidden="true" aria-pressed="false">Debug</button>
                        </div>
                        <button id="thinkingCardCriticButton" type="button" data-thinking-role="critic" aria-hidden="true" aria-expanded="false" aria-controls="loadingIndicatorDetail">Critic</button>
                        <button id="thinkingCardToggleButton" type="button" data-thinking-role="toggle" aria-hidden="true" aria-expanded="true" aria-controls="loadingIndicatorDetail" aria-label="Collapse thinking details" title="Collapse thinking details">
                            <span class="thinking-card-toggle-icon" aria-hidden="true">⌄</span>
                            <span class="visually-hidden">Toggle thinking details</span>
                        </button>
                        <button type="button" class="thinking-card-size-button" data-thinking-role="size-decrease" aria-hidden="true">−</button>
                        <button type="button" class="thinking-card-size-button" data-thinking-role="size-increase" aria-hidden="true">+</button>
                        <button id="retryThinkingButton" type="button" data-thinking-role="retry" aria-hidden="true">Retry</button>
                        <button id="copyThinkingDiagnosticsButton" type="button" data-thinking-role="copy" aria-hidden="true">Copy diagnostic snapshot</button>
                        <button id="abortButton" type="button" data-thinking-role="abort" aria-hidden="true"></button>
                    </div>
                    <div class="thinking-card-body" id="loadingIndicatorDetail" data-thinking-role="detail" aria-live="polite"></div>
                </div>
            </div>
            <button id="sendButton"></button>
            <textarea id="promptInput"></textarea>
            <input type="checkbox" id="annotationToggle" />
        `;
        seedActiveThinkingCardSession();
    });

    afterEach(() => {
        jest.restoreAllMocks();
        delete global.fetch;
        window.localStorage.removeItem('von:thinkingCardMode');
    });

    function getRetainedThinkingCardElements() {
        const wrapper = document.querySelector('.thinking-card-inline-slot .thinking-card-wrapper');
        if (!wrapper) {
            return null;
        }
        return {
            wrapper,
            toggleButton: wrapper.querySelector('[data-thinking-role="toggle"]'),
            detail: wrapper.querySelector('[data-thinking-role="detail"]'),
            copyButton: wrapper.querySelector('[data-thinking-role="copy"]'),
            criticButton: wrapper.querySelector('[data-thinking-role="critic"]'),
            sizeIncreaseButton: wrapper.querySelector('[data-thinking-role="size-increase"]'),
            sizeDecreaseButton: wrapper.querySelector('[data-thinking-role="size-decrease"]')
        };
    }

    test('keeps critic control hidden when completed thinking has no critic output', () => {
        const request = {
            thinkingStartedAtMs: Date.now() - 1000,
            thinkingCardDisplayState: { expanded: false, autoFurlApplied: true },
            latestProgress: {
                status: 'completed',
                phase_label: 'Complete',
                result_summary: 'Response generated'
            }
        };

        __testOnly_setThinkingCardRequests(request, null);
        __testOnly_setThinkingState(false, request, { preserveFinishedCard: true });
        __testOnly_refreshThinkingCardProgressUi(request);

        const criticButton = document.getElementById('thinkingCardCriticButton');
        expect(criticButton.getAttribute('aria-hidden')).toBe('true');
        expect(criticButton.disabled).toBe(true);
        expect(document.getElementById('loadingIndicatorDetail').textContent).not.toContain('Critic review');
    });

    test.each([
        ['completed', 'completed', 'Complete'],
        ['error', 'error', 'Failed'],
        ['failed', 'error', 'Failed'],
        ['cancelled', 'cancelled', 'Cancelled']
    ])('shows a %s turn outcome immediately as terminal', (outcomeStatus, progressStatus, badgeText) => {
        const request = {
            sessionId: 'thinking-card-test-session',
            thinkingStartedAtMs: Date.now() - 1000,
            latestProgress: {
                status: 'heartbeat',
                phase: 'response_finalising',
                phase_label: 'Finalising response',
                liveness_state: 'waiting',
                sequence_no: 7
            },
            turnOutcome: {
                status: outcomeStatus,
                summary: `${outcomeStatus} outcome`
            }
        };

        __testOnly_setThinkingCardRequests(request, null);
        __testOnly_setThinkingState(true, request);

        const terminalProgress = __testOnly_applyImmediateThinkingTerminalOutcome(request);

        expect(terminalProgress.status).toBe(progressStatus);
        expect(document.getElementById('thinkingCardStatusBadge').textContent).toBe(badgeText);
        expect(Number.isFinite(request.thinkingFinishedAtMs)).toBe(true);
    });

    test('keeps an already-reported canonical terminal progress event', () => {
        const canonicalProgress = {
            status: 'completed',
            phase: 'response_finalising',
            phase_label: 'Canonical completion',
            result_summary: 'Canonical result summary',
            sequence_no: 11
        };
        const request = {
            sessionId: 'thinking-card-test-session',
            thinkingStartedAtMs: Date.now() - 1000,
            latestProgress: canonicalProgress,
            turnOutcome: {
                status: 'completed',
                summary: 'Synthetic summary must not replace canonical telemetry'
            }
        };

        __testOnly_setThinkingCardRequests(request, null);
        __testOnly_setThinkingState(true, request);

        expect(__testOnly_applyImmediateThinkingTerminalOutcome(request)).toBe(canonicalProgress);
        expect(request.latestProgress.result_summary).toBe('Canonical result summary');
    });

    test.each([
        ['successful', true, { response: 'Done' }, 'Complete'],
        ['failed', false, { error: 'The turn failed' }, 'Failed'],
        ['typed non-success', true, {
            success: false,
            terminal_status: 'failed',
            response: 'The requested effect was not completed'
        }, 'Failed'],
        ['deliverable partial effect outcome', true, {
            success: true,
            terminal_status: 'effect_partially_completed',
            response: 'Useful completed work, with one known-no-change failure.'
        }, 'Complete']
    ])('terminalises a %s delivery without client-side queue terminalisation', async (_label, responseOk, responseData, badgeText) => {
        const { getUserContext } = require('../apiService.js');
        getUserContext.mockReturnValue({
            user_id: 'user',
            org_id: 'org',
            language: 'en-NZ',
            gmail_profile: null
        });
        document.getElementById('promptInput').value = 'Complete this bounded turn';

        const fetchCalls = [];

        global.fetch = jest.fn((url, options = {}) => {
            fetchCalls.push({ url, options });
            if (url === '/von/api/chat_prompt_queue' && options.method === 'POST') {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        item: {
                            queue_id: 'queue-terminal-test',
                            session_id: 'thinking-card-test-session',
                            prompt_raw: 'Complete this bounded turn',
                            status: 'queued'
                        }
                    })
                });
            }
            if (typeof url === 'string' && url.startsWith('/api/settings/')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ show_tool_use_during_thinking: true })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/progress/')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        status: 'heartbeat',
                        phase: 'response_finalising',
                        phase_label: 'Finalising response',
                        liveness_state: 'waiting'
                    })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/generate')) {
                return Promise.resolve({
                    ok: responseOk,
                    json: async () => responseData
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/history/length')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ history_length: 0, authenticated: true })
                });
            }
            return Promise.resolve({ ok: true, json: async () => ({}) });
        });

        await expect(sendMessage()).resolves.toBeUndefined();
        expect(document.getElementById('thinkingCardStatusBadge').textContent).toBe(badgeText);
        expect(fetchCalls.some(({ url }) => String(url).includes('/finish'))).toBe(false);
    });

    test.each([false, true])('sending reveals the new turn and respects manual scrolling during the response (scroll away: %s)', async (scrollAway) => {
        const { getUserContext } = require('../apiService.js');
        getUserContext.mockReturnValue({ user_id: 'user', org_id: 'org', language: 'en-NZ' });
        document.getElementById('promptInput').value = 'Show the latest turn';
        const originalHeight = Object.getOwnPropertyDescriptor(document.documentElement, 'scrollHeight');
        const originalViewport = Object.getOwnPropertyDescriptor(window, 'innerHeight');
        const originalScroll = Object.getOwnPropertyDescriptor(window, 'scrollY');
        Object.defineProperty(document.documentElement, 'scrollHeight', {
            configurable: true,
            get: () => 1800 + document.querySelectorAll('.message-container').length * 300
        });
        Object.defineProperty(window, 'innerHeight', { value: 600, configurable: true });
        Object.defineProperty(window, 'scrollY', { value: 100, writable: true, configurable: true });
        jest.spyOn(window, 'scrollTo').mockImplementation(({ top }) => {
            window.scrollY = Math.min(top, document.documentElement.scrollHeight - window.innerHeight);
        });
        document.getElementById('scrollableField').getBoundingClientRect = () => ({
            bottom: document.documentElement.scrollHeight - 200 - window.scrollY
        });
        let resolveGenerate;
        global.fetch = jest.fn((url, options = {}) => {
            if (url === '/von/api/chat_prompt_queue' && options.method === 'POST') {
                return Promise.resolve({ ok: true, json: async () => ({ item: {
                    queue_id: 'queue-scroll-test', session_id: 'thinking-card-test-session',
                    prompt_raw: 'Show the latest turn', status: 'queued'
                } }) });
            }
            if (String(url).startsWith('/von/generate')) {
                return new Promise((resolve) => {
                    resolveGenerate = () => resolve({ ok: true, json: async () => ({ response: 'Latest answer' }) });
                });
            }
            return Promise.resolve({ ok: true, json: async () => ({}) });
        });
        try {
            const sending = sendMessage();
            for (let flush = 0; flush < 40 && !resolveGenerate; flush += 1) {
                await Promise.resolve();
            }
            expect(resolveGenerate).toBeDefined();
            expect(document.querySelector('.user-turn').textContent).toContain('Show the latest turn');
            expect(window.scrollY).toBe(document.documentElement.scrollHeight - 176 - window.innerHeight);
            if (scrollAway) window.scrollY = 100;
            window.scrollTo.mockClear();
            resolveGenerate();
            await sending;
            expect(document.querySelector('.assistant-turn')).toBeTruthy();
            if (scrollAway) {
                expect(window.scrollTo).not.toHaveBeenCalled();
                expect(window.scrollY).toBe(100);
            } else {
                expect(window.scrollTo).toHaveBeenCalled();
                expect(window.scrollY).toBe(document.documentElement.scrollHeight - 176 - window.innerHeight);
            }
        } finally {
            for (const [target, key, descriptor] of [
                [document.documentElement, 'scrollHeight', originalHeight],
                [window, 'innerHeight', originalViewport],
                [window, 'scrollY', originalScroll]
            ]) {
                if (descriptor) Object.defineProperty(target, key, descriptor);
                else delete target[key];
            }
        }
    });

    test('preserves the active user turn when a delayed history load finishes after send', async () => {
        const { getUserContext } = require('../apiService.js');
        jest.spyOn(window, 'scrollTo').mockImplementation(() => {});
        getUserContext.mockReturnValue({
            user_id: 'user',
            org_id: 'org',
            language: 'en-NZ',
            gmail_profile: null
        });
        document.getElementById('promptInput').value = 'Current prompt';

        let resolveHistory;
        let resolveGenerate;
        let clientRequestId = null;
        global.fetch = jest.fn((url, options = {}) => {
            if (typeof url === 'string' && url.startsWith('/von/history?')) {
                return new Promise((resolve) => {
                    resolveHistory = () => resolve({
                        ok: true,
                        status: 200,
                        json: async () => ({
                            history: [
                                {
                                    role: 'user',
                                    content: 'Previous prompt',
                                    turn_id: 'u-previous-request',
                                    timestamp: '2026-09-01T21:31:32Z'
                                },
                                {
                                    role: 'assistant',
                                    content: 'Previous answer',
                                    turn_id: 'a-previous-request',
                                    timestamp: '2026-09-01T21:33:40Z'
                                }
                            ],
                            segments_returned: 1,
                            total_segments: 1,
                            has_more_history: false
                        })
                    });
                });
            }
            if (url === '/von/api/chat_prompt_queue' && options.method === 'POST') {
                const requestBody = JSON.parse(options.body);
                clientRequestId = requestBody.client_request_id;
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        item: {
                            queue_id: 'queue-history-race',
                            session_id: 'thinking-card-test-session',
                            prompt_raw: 'Current prompt',
                            client_request_id: clientRequestId,
                            status: 'queued'
                        }
                    })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/generate')) {
                const requestBody = JSON.parse(options.body);
                clientRequestId = requestBody.client_request_id;
                return new Promise((resolve) => {
                    resolveGenerate = () => resolve({
                        ok: true,
                        json: async () => ({
                            response: 'Current answer',
                            request_id: clientRequestId,
                            llm_debug: { request_id: clientRequestId, model: 'test-model' }
                        })
                    });
                });
            }
            if (typeof url === 'string' && url.startsWith('/api/settings/')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ show_tool_use_during_thinking: true })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/progress/')) {
                return Promise.resolve({
                    ok: true,
                    status: 202,
                    json: async () => ({ status: 'thinking', phase: 'context_build' })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/history/length')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ history_length: 2, authenticated: true })
                });
            }
            return Promise.resolve({ ok: true, json: async () => ({}) });
        });

        const historyPromise = __testOnly_loadChatHistory({ segments: 1 });
        const sendPromise = sendMessage();
        for (
            let flush = 0;
            flush < 12 && (!clientRequestId || typeof resolveHistory !== 'function');
            flush += 1
        ) {
            await Promise.resolve();
        }

        expect(clientRequestId).toBeTruthy();
        expect(typeof resolveHistory).toBe('function');
        expect(document.querySelectorAll('.user-turn')).toHaveLength(1);
        expect(document.querySelector('.user-turn').textContent).toContain('Current prompt');

        resolveHistory();
        await expect(historyPromise).resolves.toBe(true);

        const visibleTurns = Array.from(
            document.querySelectorAll('#scrollableField .message-container')
        );
        expect(visibleTurns).toHaveLength(3);
        expect(visibleTurns[0].textContent).toContain('Previous prompt');
        expect(visibleTurns[1].querySelector('.chat-message-text').dataset.originalText).toBe(
            'Previous answer'
        );
        expect(visibleTurns[2].textContent).toContain('Current prompt');
        expect(visibleTurns[2].dataset.turnId).toBe(`u-${clientRequestId}`);
        expect(document.querySelectorAll(
            `.message-container[data-turn-id="u-${clientRequestId}"]`
        )).toHaveLength(1);
        expect(document.getElementById('thinkingCardWrapper').getAttribute('aria-hidden')).toBe('false');

        for (let flush = 0; flush < 8 && !resolveGenerate; flush += 1) {
            await Promise.resolve();
        }
        expect(typeof resolveGenerate).toBe('function');
        resolveGenerate();
        await expect(sendPromise).resolves.toBeUndefined();

        const currentAnswerTurns = document.querySelectorAll(
            `.message-container[data-turn-id="a-${clientRequestId}"]`
        );
        expect(currentAnswerTurns).toHaveLength(1);
        expect(currentAnswerTurns[0].querySelector('.chat-message-text').dataset.originalText).toBe(
            'Current answer'
        );
    });

    test('replaces a history projection when live delivery has the same stable turn id', () => {
        jest.spyOn(window, 'scrollTo').mockImplementation(() => {});
        __testOnly_appendMessage(
            'Von',
            'Persisted answer',
            'a-stable-request',
            false,
            true,
            '2026-09-02T12:28:38Z'
        );
        __testOnly_appendMessage(
            'Von',
            'Live answer',
            'a-stable-request',
            false,
            false,
            '2026-09-02T12:28:38Z'
        );

        const matchingTurns = document.querySelectorAll(
            '.message-container[data-turn-id="a-stable-request"]'
        );
        expect(matchingTurns).toHaveLength(1);
        expect(matchingTurns[0].querySelector('.chat-message-text').dataset.originalText).toBe(
            'Live answer'
        );
        expect(matchingTurns[0].textContent).not.toContain('(history)');
    });

    test('shows concise critic review from completed thinking card on demand', async () => {
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            writable: true,
            value: { writeText: jest.fn().mockResolvedValue(undefined) }
        });
        const request = {
            clientRequestId: 'req-critic-visible',
            resultTurnId: 'a-critic-visible',
            thinkingStartedAtMs: Date.now() - 1000,
            thinkingCardDisplayState: { expanded: false, autoFurlApplied: true },
            latestProgress: {
                request_id: 'req-critic-visible',
                status: 'completed',
                phase_label: 'Complete',
                result_summary: 'Response generated'
            },
            criticOutput: {
                source: 'turn_execution_diagnostics.critic_verdict',
                verdict: 'follow_up_required',
                assessment_summary: 'The answer cites a claim that was not supported by retrieved evidence.',
                has_unresolved_checks: true,
                unresolved_check_count: 1,
                recommendations: ['Either fetch supporting evidence or narrow the claim.'],
                required_evidence_answer_consistency_blocker: {
                    failure_code: 'unsupported_claims',
                    failure_codes: ['unsupported_claims'],
                    status: 'not_satisfied',
                    status_reason: 'Evidence does not include the specific relation.'
                },
                evidence_payload: {
                    answer_consistency_blocker: {
                        failure_code: 'unsupported_claims_warning',
                        status_reason: 'Unsupported claim remains in the visible answer.'
                    }
                }
            }
        };

        expect(__testOnly_buildThinkingCriticViewModel(request)).toEqual(expect.objectContaining({
            verdict: 'follow_up_required',
            assessmentSummary: expect.stringContaining('not supported')
        }));

        __testOnly_setThinkingCardRequests(request, null);
        __testOnly_setThinkingState(false, request, { preserveFinishedCard: true });
        __testOnly_refreshThinkingCardProgressUi(request);
        __testOnly_bindThinkingCardControls();

        const criticButton = document.getElementById('thinkingCardCriticButton');
        expect(criticButton.getAttribute('aria-hidden')).toBe('false');
        expect(criticButton.getAttribute('aria-expanded')).toBe('false');

        criticButton.click();

        const detail = document.getElementById('loadingIndicatorDetail');
        expect(criticButton.getAttribute('aria-expanded')).toBe('true');
        expect(document.getElementById('thinkingCardWrapper').classList.contains('is-expanded')).toBe(true);
        expect(detail.textContent).toContain('Critic review');
        expect(detail.textContent).toContain('follow_up_required');
        expect(detail.textContent).toContain('not supported');
        expect(detail.textContent).toContain('Either fetch supporting evidence');
        expect(detail.textContent).toContain('unsupported_claims');
        expect(detail.textContent).toContain('unsupported_claims_warning');
        expect(detail.textContent).not.toContain('"evidence_payload"');

        const copyButton = detail.querySelector('[data-thinking-action="critic-copy"]');
        expect(copyButton).not.toBeNull();
        await __testOnly_copyThinkingCriticDetails(copyButton, request);
        const copied = JSON.parse(navigator.clipboard.writeText.mock.calls[0][0]);
        expect(copied.schema_version).toBe('thinking_card_critic_output.v1');
        expect(copied.request_id).toBe('req-critic-visible');
        expect(copied.critic_verdict.evidence_payload.answer_consistency_blocker.failure_code)
            .toBe('unsupported_claims_warning');
    });

    test('mode switch rerenders the active card without changing the request path', () => {
        const request = {
            thinkingStartedAtMs: Date.now() - 1000,
            latestProgress: {
                status: 'llm_call_start',
                phase: 'selector_decision',
                stage: 'selector_decision',
                selected_workflow_id: '#V#tool_calling_workflow',
                selected_workflow_name: 'Tool calling workflow',
                workflow_selector_verdict: 'tool_seeking',
                workflow_selector_source: 'selector',
                model: 'gpt-5-mini',
                provider: 'openai',
                llm_request_state: 'sent',
                llm_request: {
                    prompt: {
                        text: 'Select a workflow using represented workflow metadata.',
                        char_count: 54
                    }
                }
            },
            workflowStagePath: {
                path: [
                    { stage_id: 'selector_decision', stage_label: 'Select workflow' }
                ]
            }
        };

        __testOnly_setThinkingCardRequests(request, null);
        __testOnly_refreshThinkingCardProgressUi(request);
        __testOnly_bindThinkingCardControls();

        const detail = document.getElementById('loadingIndicatorDetail');
        const defaultButton = document.querySelector('[data-thinking-mode="default"]');
        const expertButton = document.querySelector('[data-thinking-mode="expert"]');
        const debugButton = document.querySelector('[data-thinking-mode="debug"]');

        expect(defaultButton.getAttribute('aria-pressed')).toBe('true');
        expect(detail.textContent).toContain('Selected Tool calling workflow');
        expect(detail.innerHTML).not.toContain('Prepared prompt preview');

        expertButton.click();
        expect(request.thinkingCardMode).toBe('expert');
        expect(expertButton.getAttribute('aria-pressed')).toBe('true');
        expect(detail.innerHTML).toContain('Selected workflow');
        expect(detail.innerHTML).toContain('LLM model');
        expect(detail.innerHTML).not.toContain('Prepared prompt preview');

        debugButton.click();
        expect(request.thinkingCardMode).toBe('debug');
        expect(debugButton.getAttribute('aria-pressed')).toBe('true');
        expect(detail.innerHTML).toContain('Prepared prompt preview');
        expect(detail.innerHTML).toContain('LLM provider');
    });

    test('persists the selected thinking-card mode for new cards', () => {
        const firstRequest = {
            thinkingStartedAtMs: Date.now() - 1000,
            latestProgress: {
                status: 'pending',
                phase: 'workflow_dispatch',
                phase_label: 'Preparing workflow dispatch'
            }
        };
        const nextRequest = {
            thinkingStartedAtMs: Date.now(),
            latestProgress: {
                status: 'pending',
                phase: 'selector_decision',
                phase_label: 'Selecting workflow'
            }
        };

        __testOnly_setThinkingCardRequests(firstRequest, null);
        __testOnly_refreshThinkingCardProgressUi(firstRequest);
        __testOnly_bindThinkingCardControls();

        document.querySelector('[data-thinking-mode="expert"]').click();

        expect(firstRequest.thinkingCardMode).toBe('expert');
        expect(window.localStorage.getItem('von:thinkingCardMode')).toBe('expert');
        expect(__testOnly_getThinkingCardMode(nextRequest)).toBe('expert');

        __testOnly_setThinkingCardRequests(nextRequest, null);
        __testOnly_refreshThinkingCardProgressUi(nextRequest);

        expect(document.querySelector('[data-thinking-mode="expert"]').getAttribute('aria-pressed')).toBe('true');
        expect(document.getElementById('thinkingCardWrapper').classList.contains('thinking-card-mode-expert')).toBe(true);
    });

    test('marks active expert cards as free-height and disables manual size controls', () => {
        const request = {
            thinkingCardMode: 'expert',
            thinkingStartedAtMs: Date.now() - 1000,
            latestProgress: {
                status: 'pending',
                phase: 'tool_execute',
                phase_label: 'Executing tools'
            },
            activityHistory: [{
                sequenceNo: 1,
                label: 'Tool call: search_knowledge_base',
                detail: 'Searching indexed knowledge',
                state: 'pending',
                status: 'tool_call_start',
                stage: 'tool_execute',
                eventKind: 'tool_call_start',
                groupCount: 1
            }]
        };

        __testOnly_setThinkingCardRequests(request, null);
        __testOnly_setThinkingState(true, request);
        __testOnly_refreshThinkingCardProgressUi(request);

        const wrapper = document.getElementById('thinkingCardWrapper');
        const detail = document.getElementById('loadingIndicatorDetail');
        const sizeDecreaseButton = document.querySelector('[data-thinking-role="size-decrease"]');
        const sizeIncreaseButton = document.querySelector('[data-thinking-role="size-increase"]');

        expect(wrapper.classList.contains('is-active-turn')).toBe(true);
        expect(wrapper.classList.contains('thinking-card-mode-expert')).toBe(true);
        expect(detail.style.height).toBe('');
        expect(sizeDecreaseButton.disabled).toBe(true);
        expect(sizeIncreaseButton.disabled).toBe(true);
    });

    test('keeps card expanded while active and disables collapse toggle', async () => {
        const { getUserContext } = require('../apiService.js');
        getUserContext.mockReturnValue({
            user_id: 'user',
            org_id: 'org',
            language: 'en-NZ',
            gmail_profile: null
        });

        document.getElementById('promptInput').value = 'test prompt';

        let generateSignal = null;
        global.fetch = jest.fn((url, options = {}) => {
            if (typeof url === 'string' && url.startsWith('/api/settings/')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ show_tool_use_during_thinking: true })
                });
            }

            if (typeof url === 'string' && url.startsWith('/von/progress/')) {
                return Promise.resolve({
                    ok: true,
                    status: 202,
                    json: async () => ({})
                });
            }

            if (typeof url === 'string' && url.startsWith('/von/history/length')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ history_length: 0, authenticated: true })
                });
            }

            if (typeof url === 'string' && url.startsWith('/von/generate')) {
                generateSignal = options.signal;
                return new Promise((resolve, reject) => {
                    if (generateSignal) {
                        generateSignal.addEventListener('abort', () => {
                            const err = new Error('aborted');
                            err.name = 'AbortError';
                            reject(err);
                        });
                    }
                });
            }

            return Promise.resolve({ ok: true, json: async () => ({}) });
        });

        const sendPromise = sendMessage();
        const toggleButton = document.getElementById('thinkingCardToggleButton');
        const wrapper = document.getElementById('thinkingCardWrapper');
        const detail = document.getElementById('loadingIndicatorDetail');

        expect(toggleButton.getAttribute('aria-hidden')).toBe('false');
        expect(toggleButton.getAttribute('aria-expanded')).toBe('true');
        expect(toggleButton.getAttribute('aria-label')).toBe('Collapse thinking details');
        expect(toggleButton.getAttribute('title')).toBe('Collapse thinking details');
        expect(toggleButton.disabled).toBe(true);

        toggleButton.click();

        expect(toggleButton.getAttribute('aria-expanded')).toBe('true');
        expect(toggleButton.getAttribute('aria-label')).toBe('Collapse thinking details');
        expect(toggleButton.getAttribute('title')).toBe('Collapse thinking details');
        expect(wrapper.classList.contains('is-collapsed')).toBe(false);
        expect(detail.getAttribute('aria-hidden')).toBe('false');

        for (let flush = 0; flush < 8; flush += 1) {
            await Promise.resolve();
        }
        document.getElementById('abortButton').click();
        await new Promise((r) => setTimeout(r, 0));

        expect(generateSignal).not.toBeNull();
        expect(generateSignal.aborted).toBe(true);
        expect(toggleButton.getAttribute('aria-hidden')).toBe('true');

        await expect(sendPromise).resolves.toBeUndefined();
    });

    test('renders structured pending progress payloads instead of generic waiting placeholder', async () => {
        const { getUserContext } = require('../apiService.js');
        getUserContext.mockReturnValue({
            user_id: 'user',
            org_id: 'org',
            language: 'en-NZ',
            gmail_profile: null
        });

        document.getElementById('promptInput').value = 'https://arxiv.org/abs/2602.20478';

        let generateSignal = null;
        global.fetch = jest.fn((url, options = {}) => {
            if (typeof url === 'string' && url.startsWith('/api/settings/')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ show_tool_use_during_thinking: true })
                });
            }

            if (typeof url === 'string' && url.startsWith('/von/progress/')) {
                return Promise.resolve({
                    ok: true,
                    status: 202,
                    json: async () => ({
                        status: 'pending',
                        phase: 'context_build',
                        phase_label: 'Initialising request',
                        liveness_state: 'waiting',
                        result_summary: 'Resolving session scope, namespace, and chat-history context before workflow/tool selection.',
                        subtask: 'request setup'
                    })
                });
            }

            if (typeof url === 'string' && url.startsWith('/von/history/length')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ history_length: 0, authenticated: true })
                });
            }

            if (typeof url === 'string' && url.startsWith('/von/generate')) {
                generateSignal = options.signal;
                return new Promise((resolve, reject) => {
                    if (generateSignal) {
                        generateSignal.addEventListener('abort', () => {
                            const err = new Error('aborted');
                            err.name = 'AbortError';
                            reject(err);
                        });
                    }
                });
            }

            return Promise.resolve({ ok: true, json: async () => ({}) });
        });

        const sendPromise = sendMessage();
        await new Promise((r) => setTimeout(r, 0));
        await new Promise((r) => setTimeout(r, 0));

        const indicatorText = document.querySelector('.loading-indicator-text');
        expect(indicatorText.textContent).toContain('Initialising request');
        expect(indicatorText.textContent).toContain('request setup');
        expect(document.getElementById('loadingIndicatorDetail').innerHTML).toContain('Resolving session scope, namespace, and chat-history context');

        document.getElementById('abortButton').click();
        await new Promise((r) => setTimeout(r, 0));
        await expect(sendPromise).resolves.toBeUndefined();
    });

    test('progress poll timeout falls back to retryable waiting state instead of freezing the card', async () => {
        jest.useFakeTimers();
        try {
            const { getUserContext } = require('../apiService.js');
            getUserContext.mockReturnValue({
                user_id: 'user',
                org_id: 'org',
                language: 'en-NZ',
                gmail_profile: null
            });

            document.getElementById('promptInput').value = 'slow progress prompt';

            let generateSignal = null;
            global.fetch = jest.fn((url, options = {}) => {
                if (typeof url === 'string' && url.startsWith('/api/settings/')) {
                    return Promise.resolve({
                        ok: true,
                        json: async () => ({ show_tool_use_during_thinking: true })
                    });
                }

                if (typeof url === 'string' && url.startsWith('/von/progress/')) {
                    return new Promise((resolve, reject) => {
                        options.signal?.addEventListener('abort', () => {
                            const err = new Error('progress timeout');
                            err.name = 'AbortError';
                            reject(err);
                        });
                    });
                }

                if (typeof url === 'string' && url.startsWith('/von/history/length')) {
                    return Promise.resolve({
                        ok: true,
                        json: async () => ({ history_length: 0, authenticated: true })
                    });
                }

                if (typeof url === 'string' && url.startsWith('/von/generate')) {
                    generateSignal = options.signal;
                    return new Promise((resolve, reject) => {
                        generateSignal?.addEventListener('abort', () => {
                            const err = new Error('aborted');
                            err.name = 'AbortError';
                            reject(err);
                        });
                    });
                }

                return Promise.resolve({ ok: true, json: async () => ({}) });
            });

            const sendPromise = sendMessage();
            for (let flush = 0; flush < 8; flush += 1) {
                await Promise.resolve();
            }
            const progressPollTimeoutMs = __testOnly_getThinkingProgressPollFetchTimeoutMs();

            const indicatorText = document.querySelector('.loading-indicator-text');
            expect(indicatorText.textContent).toContain('Preparing response');
            expect(indicatorText.textContent).toContain('request setup');
            expect(document.getElementById('loadingIndicatorDetail').innerHTML)
                .toContain('No live progress has been received yet.');

            jest.advanceTimersByTime(2_100);
            await Promise.resolve();
            await Promise.resolve();

            expect(indicatorText.textContent).toContain('Preparing response');
            expect(indicatorText.textContent).not.toContain('Retrying live progress');
            expect(document.getElementById('loadingIndicatorDetail').innerHTML)
                .toContain('No live progress has been received yet.');
            expect(document.getElementById('loadingIndicatorDetail').innerHTML)
                .not.toContain('timed out after');

            jest.advanceTimersByTime(progressPollTimeoutMs);
            await Promise.resolve();
            await Promise.resolve();

            expect(indicatorText.textContent).toContain('Still preparing response');
            expect(document.getElementById('loadingIndicatorDetail').innerHTML)
                .toContain('remain delayed');
            expect(document.getElementById('loadingIndicatorDetail').innerHTML)
                .not.toContain('timed out after');

            jest.advanceTimersByTime(progressPollTimeoutMs);
            await Promise.resolve();
            await Promise.resolve();

            expect(document.getElementById('loadingIndicatorDetail').innerHTML)
                .toContain('remain delayed');

            document.getElementById('abortButton').click();
            await Promise.resolve();
            await expect(sendPromise).resolves.toBeUndefined();
        } finally {
            jest.useRealTimers();
        }
    });

    test('allows unfurl after terminal progress even while request is still active', async () => {
        const { getUserContext } = require('../apiService.js');
        getUserContext.mockReturnValue({
            user_id: 'user',
            org_id: 'org',
            language: 'en-NZ',
            gmail_profile: null
        });
        document.getElementById('promptInput').value = 'test prompt';

        let generateSignal = null;
        let progressPollCount = 0;
        global.fetch = jest.fn((url, options = {}) => {
            if (typeof url === 'string' && url.startsWith('/api/settings/')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ show_tool_use_during_thinking: true })
                });
            }

            if (typeof url === 'string' && url.startsWith('/von/progress/')) {
                progressPollCount += 1;
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        status: 'pending',
                        orchestrator_status: 'completed',
                        liveness_state: 'active',
                        phase: 'response_finalising',
                        phase_label: 'Finalising response',
                        tool: 'response_finalising',
                        result_summary: 'Preparing response payload'
                    })
                });
            }

            if (typeof url === 'string' && url.startsWith('/von/history/length')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ history_length: 0, authenticated: true })
                });
            }

            if (typeof url === 'string' && url.startsWith('/von/generate')) {
                generateSignal = options.signal;
                return new Promise((resolve, reject) => {
                    if (generateSignal) {
                        generateSignal.addEventListener('abort', () => {
                            const err = new Error('aborted');
                            err.name = 'AbortError';
                            reject(err);
                        });
                    }
                });
            }

            return Promise.resolve({ ok: true, json: async () => ({}) });
        });

        const sendPromise = sendMessage();
        const toggleButton = document.getElementById('thinkingCardToggleButton');
        const wrapper = document.getElementById('thinkingCardWrapper');
        const detail = document.getElementById('loadingIndicatorDetail');

        expect(toggleButton.disabled).toBe(true);

        await new Promise((r) => setTimeout(r, 0));
        await new Promise((r) => setTimeout(r, 0));

        expect(progressPollCount).toBeGreaterThan(0);
        expect(toggleButton.disabled).toBe(false);
        expect(toggleButton.getAttribute('aria-expanded')).toBe('false');
        expect(wrapper.classList.contains('is-collapsed')).toBe(true);
        expect(detail.getAttribute('aria-hidden')).toBe('true');
        expect(document.getElementById('thinkingCardStatusBadge').textContent).toBe('Complete');
        expect(document.getElementById('thinkingCardStatusBadge').classList.contains('completed')).toBe(true);

        toggleButton.click();

        expect(toggleButton.getAttribute('aria-expanded')).toBe('true');
        expect(wrapper.classList.contains('is-expanded')).toBe(true);

        document.getElementById('abortButton').click();
        await new Promise((r) => setTimeout(r, 0));

        expect(generateSignal).not.toBeNull();
        expect(generateSignal.aborted).toBe(true);
        await expect(sendPromise).resolves.toBeUndefined();
    });

    test('retains finished run history inline per turn and allows expanding afterwards', async () => {
        const { getUserContext } = require('../apiService.js');
        getUserContext.mockReturnValue({
            user_id: 'user',
            org_id: 'org',
            language: 'en-NZ',
            gmail_profile: null
        });
        const writeText = jest.fn().mockResolvedValue(undefined);
        Object.assign(navigator, {
            clipboard: { writeText }
        });

        document.getElementById('promptInput').value = 'test prompt';

        global.fetch = jest.fn((url) => {
            if (typeof url === 'string' && url.startsWith('/api/settings/')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ show_tool_use_during_thinking: true })
                });
            }

            if (typeof url === 'string' && url.startsWith('/von/progress/')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        status: 'completed',
                        phase: 'tool_execute',
                        phase_label: 'Executing tools',
                        tool: 'search_knowledge_base',
                        result_summary: 'Completed'
                    })
                });
            }

            if (typeof url === 'string' && url.startsWith('/von/history/length')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ history_length: 0, authenticated: true })
                });
            }

            if (typeof url === 'string' && url.startsWith('/von/generate')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        response: 'Done',
                        llm_debug: {
                            model: 'gpt-5.2',
                            llm_usage_cost_summary: {
                                schema_version: 'llm_usage_cost_summary.v1',
                                call_count: 1,
                                unique_call_count: 1,
                                usage: {
                                    status: 'reported',
                                    input_tokens: 120,
                                    output_tokens: 8,
                                    total_tokens: 128
                                },
                                estimated_cost: {
                                    status: 'estimated',
                                    amount: 0.001234,
                                    known_amount: 0.001234,
                                    currency: 'USD'
                                },
                                model_identities: [{
                                    provider: 'openai',
                                    effective_model: 'gpt-5.2',
                                    model_identity_source: 'provider_response',
                                    call_count: 1
                                }]
                            }
                        }
                    })
                });
            }

            return Promise.resolve({ ok: true, json: async () => ({}) });
        });

        await expect(sendMessage()).resolves.toBeUndefined();

        const activeWrapper = document.getElementById('thinkingCardWrapper');
        const retained = getRetainedThinkingCardElements();

        expect(activeWrapper.getAttribute('aria-hidden')).toBe('true');
        expect(retained).not.toBeNull();
        expect(retained.toggleButton.getAttribute('aria-expanded')).toBe('false');
        expect(retained.toggleButton.getAttribute('aria-label')).toBe('Expand thinking details');
        expect(retained.toggleButton.getAttribute('title')).toBe('Expand thinking details');
        expect(retained.detail.getAttribute('aria-hidden')).toBe('true');
        expect(retained.detail.innerHTML).toContain('search_knowledge_base');
        expect(retained.detail.innerHTML).toContain('Model usage');
        expect(retained.detail.innerHTML).toContain('openai/gpt-5.2');
        expect(retained.detail.innerHTML).toContain('120 input');
        expect(retained.detail.innerHTML).toContain('8 output');
        expect(retained.detail.innerHTML).toMatch(/estimated .*0\.001234/);
        expect(retained.copyButton.getAttribute('aria-hidden')).toBe('false');

        retained.copyButton.click();
        await Promise.resolve();
        await new Promise((resolve) => setTimeout(resolve, 0));

        expect(writeText).toHaveBeenCalledTimes(1);
        expect(JSON.parse(writeText.mock.calls[0][0])).toEqual(expect.objectContaining({
            schema_version: 'turn_live_progress_locator.v1',
            request_id: expect.any(String),
            mcp_access: {},
            retrieval_status: 'invalid_server_response'
        }));

        retained.toggleButton.click();

        expect(retained.toggleButton.getAttribute('aria-expanded')).toBe('true');
        expect(retained.toggleButton.getAttribute('aria-label')).toBe('Collapse thinking details');
        expect(retained.toggleButton.getAttribute('title')).toBe('Collapse thinking details');
        expect(retained.detail.getAttribute('aria-hidden')).toBe('false');
    });

    test('retains a finished card inline even when live progress never becomes visible', async () => {
        const { getUserContext } = require('../apiService.js');
        getUserContext.mockReturnValue({
            user_id: 'user',
            org_id: 'org',
            language: 'en-NZ',
            gmail_profile: null
        });

        document.getElementById('promptInput').value = 'fast response prompt';

        global.fetch = jest.fn((url, options = {}) => {
            if (typeof url === 'string' && url.startsWith('/api/settings/')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ show_tool_use_during_thinking: true })
                });
            }

            if (typeof url === 'string' && url.startsWith('/von/progress/')) {
                return new Promise((_resolve, reject) => {
                    options.signal?.addEventListener('abort', () => {
                        const err = new Error('aborted');
                        err.name = 'AbortError';
                        reject(err);
                    });
                });
            }

            if (typeof url === 'string' && url.startsWith('/von/history/length')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ history_length: 0, authenticated: true })
                });
            }

            if (typeof url === 'string' && url.startsWith('/von/generate')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        response: 'Done',
                        llm_debug: { model: 'gpt-5.2' }
                    })
                });
            }

            return Promise.resolve({ ok: true, json: async () => ({}) });
        });

        await expect(sendMessage()).resolves.toBeUndefined();

        const activeWrapper = document.getElementById('thinkingCardWrapper');
        const retained = getRetainedThinkingCardElements();
        const indicatorText = retained.wrapper.querySelector('.loading-indicator-text');

        expect(activeWrapper.getAttribute('aria-hidden')).toBe('true');
        expect(retained).not.toBeNull();
        expect(indicatorText.textContent).toBe('Complete');
        expect(retained.detail.innerHTML).toContain('Turn completed');
        expect(retained.detail.innerHTML).toContain('Response generated');
    });

    test('retains a completed card inline when the last live progress remains non-terminal', async () => {
        const { getUserContext } = require('../apiService.js');
        getUserContext.mockReturnValue({
            user_id: 'user',
            org_id: 'org',
            language: 'en-NZ',
            gmail_profile: null
        });

        __testOnly_setActiveChatSession('session-stale-progress-complete', 'Stale Progress Complete');
        document.getElementById('promptInput').value = 'stale pending progress';

        global.fetch = jest.fn((url) => {
            if (typeof url === 'string' && url.startsWith('/api/settings/')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ show_tool_use_during_thinking: true })
                });
            }

            if (typeof url === 'string' && url.startsWith('/von/progress/')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        status: 'thinking',
                        phase: 'plain_response',
                        stage: 'plain_response',
                        phase_label: 'Answering directly',
                        result_summary: 'Drafting a direct response',
                        liveness_state: 'active'
                    })
                });
            }

            if (typeof url === 'string' && url.startsWith('/von/history/length')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ history_length: 0, authenticated: true })
                });
            }

            if (typeof url === 'string' && url.startsWith('/von/generate')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        response: 'Done',
                        llm_debug: { model: 'gpt-5.2' }
                    })
                });
            }

            return Promise.resolve({ ok: true, json: async () => ({}) });
        });

        await expect(sendMessage()).resolves.toBeUndefined();

        const retained = getRetainedThinkingCardElements();
        const indicatorText = retained.wrapper.querySelector('.loading-indicator-text');

        expect(retained).not.toBeNull();
        expect(indicatorText.textContent).toBe('Complete');
        expect(retained.detail.innerHTML).toContain('Turn completed');
        expect(retained.detail.innerHTML).toContain('Response generated');
        expect(retained.detail.innerHTML).not.toContain('Active');
    });

    test('renders a completed task result while the foreground generate request is still pending', async () => {
        const { getUserContext, postJson } = require('../apiService.js');
        getUserContext.mockReturnValue({
            user_id: 'user',
            org_id: 'org',
            language: 'en-NZ',
            gmail_profile: null
        });
        postJson.mockReset();
        postJson.mockResolvedValue({ success: true });

        __testOnly_setActiveChatSession('session-task-result-bridge', 'Task Result Bridge');
        document.getElementById('promptInput').value = 'show the completed side-channel answer';

        let generateAbortObserved = false;
        const taskStatusCalls = [];
        const taskResultCalls = [];

        global.fetch = jest.fn((url, options = {}) => {
            if (typeof url === 'string' && url.startsWith('/api/settings/')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ show_tool_use_during_thinking: true })
                });
            }

            if (typeof url === 'string' && url.startsWith('/von/progress/')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        status: 'heartbeat',
                        phase: 'response_finalising',
                        stage: 'response_finalising',
                        phase_label: 'Finalising response',
                        result_summary: 'About to produce output',
                        liveness_state: 'waiting'
                    })
                });
            }

            if (typeof url === 'string' && url.startsWith('/von/api/task/status/')) {
                taskStatusCalls.push({ url, options });
                if (taskStatusCalls.length === 1) {
                    return Promise.resolve({
                        ok: false,
                        status: 409,
                        json: async () => ({
                            success: false,
                            error_code: 'window_context_unavailable',
                            retryable: true
                        })
                    });
                }
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    json: async () => ({
                        status: 'completed',
                        has_result: true,
                        task_id: decodeURIComponent(url.split('/').pop())
                    })
                });
            }

            if (typeof url === 'string' && url.startsWith('/von/api/task/result/')) {
                taskResultCalls.push({ url, options });
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    json: async () => ({
                        task_id: decodeURIComponent(url.split('/').pop()),
                        result: {
                            response: '**Rendered from completed task result**',
                            llm_debug: {
                                model: 'gpt-5.2',
                                request_id: decodeURIComponent(url.split('/').pop())
                            }
                        }
                    })
                });
            }

            if (typeof url === 'string' && url.startsWith('/von/api/render_markdown')) {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    json: async () => ({
                        html: 'Rendered from completed task result'
                    })
                });
            }

            if (typeof url === 'string' && url.startsWith('/von/history/length')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ history_length: 0, authenticated: true })
                });
            }

            if (typeof url === 'string' && url.startsWith('/von/generate')) {
                return new Promise((_resolve, reject) => {
                    options.signal?.addEventListener('abort', () => {
                        generateAbortObserved = true;
                        const err = new Error('aborted');
                        err.name = 'AbortError';
                        reject(err);
                    });
                });
            }

            return Promise.resolve({ ok: true, status: 200, json: async () => ({}) });
        });

        jest.useFakeTimers();
        try {
            const sendPromise = sendMessage();
            for (let flush = 0; flush < 12; flush += 1) {
                await Promise.resolve();
            }

            const initialDelayMs = __testOnly_getForegroundTaskResultPollInitialDelayMs();
            expect(initialDelayMs).toBeGreaterThanOrEqual(10_000);
            expect(taskStatusCalls).toHaveLength(0);

            jest.advanceTimersByTime(initialDelayMs - 1);
            await Promise.resolve();
            expect(taskStatusCalls).toHaveLength(0);

            jest.advanceTimersByTime(1);
            for (let flush = 0; flush < 20; flush += 1) {
                await Promise.resolve();
            }
            expect(taskStatusCalls).toHaveLength(1);
            expect(taskResultCalls).toHaveLength(0);
            expect(postJson).toHaveBeenCalledWith('/von/api/session/set_organisation', {
                organisation_concept_id: 'org'
            });

            jest.advanceTimersByTime(249);
            await Promise.resolve();
            expect(taskStatusCalls).toHaveLength(1);

            jest.advanceTimersByTime(1);
            for (let flush = 0; flush < 20; flush += 1) {
                await Promise.resolve();
            }
            await expect(sendPromise).resolves.toBeUndefined();

            const assistantMessages = Array.from(document.querySelectorAll('.message-container.assistant-turn .chat-message-text'));
            expect(assistantMessages).toHaveLength(1);
            expect(assistantMessages[0].textContent).toContain('Rendered from completed task result');
            expect(taskStatusCalls.length).toBeGreaterThan(0);
            expect(taskResultCalls.length).toBeGreaterThan(0);
            expect(taskStatusCalls[0].options.credentials).toBe('same-origin');
            expect(taskResultCalls[0].options.credentials).toBe('same-origin');
            expect(generateAbortObserved).toBe(true);

            const retained = getRetainedThinkingCardElements();
            expect(retained).not.toBeNull();
            expect(retained.detail.innerHTML).toContain('Response generated from completed task result');
        } finally {
            jest.useRealTimers();
        }
    });

    test.each(['connection', 'body', 'cancel', 'organisation'])(
        'reconciles an interrupted answer without resubmission: %s', async (scenario) => {
            const { getUserContext } = require('../apiService.js');
            const {
                __testOnly_getLiveChatRequestForSession,
                __testOnly_startOrganisationSwitchForChatTab,
                __testOnly_handleOrgSwitchFailureForChatTab
            } = require('../chatTab.js');
            getUserContext.mockReturnValue({ user_id: 'user', org_id: 'org' });
            const sessionId = 'session-interrupted-answer';
            __testOnly_setActiveChatSession(sessionId, 'Interrupted answer');
            document.getElementById('promptInput').value = 'Read the issue details';
            let finishResult;
            let resultRequested = false;
            let statusReads = 0;
            global.fetch = jest.fn(async (url, options = {}) => {
                const reply = (payload, status = 200) => ({
                    ok: status === 200, status, json: async () => payload
                });
                if (url === '/von/generate') {
                    if (scenario === 'body') {
                        return { ok: true, json: async () => { throw new TypeError('Load failed'); } };
                    }
                    throw new TypeError('Failed to fetch');
                }
                if (String(url).startsWith('/von/api/task/status/')) {
                    statusReads += 1;
                    if (scenario === 'connection' && statusReads === 1) {
                        return reply({ error: 'Task not found' }, 404);
                    }
                    return reply({ status: 'completed', has_result: true });
                }
                if (String(url).startsWith('/von/api/task/result/')) {
                    resultRequested = true;
                    // Deliberately ignore abort here: a late read must not deliver
                    // after Stop or an organisation change, even if transport races.
                    return new Promise(resolve => {
                        finishResult = () => resolve(reply({ result: {
                            response: 'Saved answer for the original request',
                            llm_debug: { model: 'test-model' }
                        } }));
                    });
                }
                if (String(url).startsWith('/von/progress/')) {
                    return reply({ status: 'working', phase: 'response_finalising' });
                }
                if (String(url).startsWith('/von/api/render_markdown')) {
                    return reply({ html: JSON.parse(options.body).text });
                }
                return reply({});
            });
            jest.useFakeTimers();
            try {
                const sendPromise = sendMessage();
                for (let i = 0; i < 50; i += 1) await Promise.resolve();
                expect(document.querySelector('.error-turn')).toBeNull();
                if (scenario === 'connection') {
                    expect(resultRequested).toBe(false);
                    await jest.advanceTimersByTimeAsync(400);
                }
                expect(resultRequested).toBe(true);
                const request = __testOnly_getLiveChatRequestForSession(sessionId);
                expect(request).toBeTruthy();
                if (scenario === 'cancel') {
                    __testOnly_bindThinkingCardControls();
                    document.getElementById('abortButton').click();
                } else if (scenario === 'organisation') {
                    __testOnly_startOrganisationSwitchForChatTab({});
                }
                finishResult();
                for (let i = 0; i < 60; i += 1) await Promise.resolve();
                await sendPromise;
                const answers = document.querySelectorAll('.assistant-turn .chat-message-text');
                if (scenario === 'cancel' || scenario === 'organisation') {
                    expect(answers).toHaveLength(0);
                } else {
                    expect(answers).toHaveLength(1);
                    expect(answers[0].dataset.originalText).toBe('Saved answer for the original request');
                    expect(request.turnOutcome.status).toBe('completed');
                }
                expect(global.fetch.mock.calls.filter(([url]) => url === '/von/generate')).toHaveLength(1);
                const originalId = JSON.parse(global.fetch.mock.calls.find(([url]) => url === '/von/generate')[1].body).client_request_id;
                expect(global.fetch.mock.calls.filter(([url]) => String(url).startsWith('/von/api/task/result/')))
                    .toEqual([[`/von/api/task/result/${originalId}`, expect.objectContaining({ credentials: 'same-origin' })]]);
            } finally {
                if (scenario === 'organisation') {
                    await __testOnly_handleOrgSwitchFailureForChatTab({});
                }
                __testOnly_resetChatRequestState();
                jest.useRealTimers();
            }
        }
    );

    test('retains a failed card inline when the last live progress remains non-terminal', async () => {
        const { getUserContext } = require('../apiService.js');
        getUserContext.mockReturnValue({
            user_id: 'user',
            org_id: 'org',
            language: 'en-NZ',
            gmail_profile: null
        });

        __testOnly_setActiveChatSession('session-stale-progress-failed', 'Stale Progress Failed');
        document.getElementById('promptInput').value = 'stale pending failure progress';

        global.fetch = jest.fn((url) => {
            if (typeof url === 'string' && url.startsWith('/api/settings/')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ show_tool_use_during_thinking: true })
                });
            }

            if (typeof url === 'string' && url.startsWith('/von/progress/')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        status: 'thinking',
                        phase: 'plain_response',
                        stage: 'plain_response',
                        phase_label: 'Answering directly',
                        result_summary: 'Drafting a direct response',
                        liveness_state: 'active'
                    })
                });
            }

            if (typeof url === 'string' && url.startsWith('/von/history/length')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ history_length: 0, authenticated: true })
                });
            }

            if (typeof url === 'string' && url.startsWith('/von/generate')) {
                return Promise.resolve({
                    ok: false,
                    json: async () => ({
                        error: 'authoritative workflow failed'
                    })
                });
            }

            return Promise.resolve({ ok: true, json: async () => ({}) });
        });

        await expect(sendMessage()).resolves.toBeUndefined();

        const retained = getRetainedThinkingCardElements();
        const indicatorText = retained.wrapper.querySelector('.loading-indicator-text');

        expect(retained).not.toBeNull();
        expect(indicatorText.textContent).toBe('Failed');
        expect(retained.detail.innerHTML).toContain('Turn failed');
        expect(retained.detail.innerHTML).toContain('authoritative workflow failed');
        expect(retained.detail.innerHTML).not.toContain('Active');
    });

    test('surfaces terminal progress failure when the generate request drops', async () => {
        const { getUserContext } = require('../apiService.js');
        getUserContext.mockReturnValue({
            user_id: 'user',
            org_id: 'org',
            language: 'en-NZ',
            gmail_profile: null
        });

        __testOnly_setActiveChatSession('session-progress-failed-network', 'Progress Failed Network');
        document.getElementById('promptInput').value = 'why did the turn fail';

        global.fetch = jest.fn((url) => {
            if (typeof url === 'string' && url.startsWith('/api/settings/')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ show_tool_use_during_thinking: true })
                });
            }

            if (typeof url === 'string' && url.startsWith('/von/progress/')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        status: 'error',
                        phase: 'workflow_execution',
                        phase_label: 'Turn failed',
                        error: 'workflow_llm_step_timeout: LLM call timed out after 45s (stage=planner, model=gemma4:31b)'
                    })
                });
            }

            if (typeof url === 'string' && url.startsWith('/von/history/length')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ history_length: 0, authenticated: true })
                });
            }

            if (typeof url === 'string' && url.startsWith('/von/generate')) {
                return Promise.reject(new TypeError('Load failed'));
            }

            return Promise.resolve({ ok: true, json: async () => ({}) });
        });

        await expect(sendMessage()).resolves.toBeUndefined();

        const errorMessage = document.querySelector('.message-container.error-turn .chat-message-text');
        const retained = getRetainedThinkingCardElements();

        expect(errorMessage.textContent).toContain('workflow_llm_step_timeout');
        expect(errorMessage.textContent).not.toContain('Network error occurred');
        expect(retained).not.toBeNull();
        expect(retained.detail.innerHTML).toContain('LLM call timed out after 45s');
    });

    test('keeps one retained thinking card per completed turn instead of replacing the previous turn', async () => {
        const { getUserContext } = require('../apiService.js');
        getUserContext.mockReturnValue({
            user_id: 'user',
            org_id: 'org',
            language: 'en-NZ',
            gmail_profile: null
        });

        global.fetch = jest.fn((url) => {
            if (typeof url === 'string' && url.startsWith('/api/settings/')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ show_tool_use_during_thinking: true })
                });
            }

            if (typeof url === 'string' && url.startsWith('/von/progress/')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        status: 'completed',
                        phase: 'tool_execute',
                        phase_label: 'Executing tools',
                        tool: 'search_knowledge_base',
                        result_summary: 'Completed'
                    })
                });
            }

            if (typeof url === 'string' && url.startsWith('/von/history/length')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ history_length: 0, authenticated: true })
                });
            }

            if (typeof url === 'string' && url.startsWith('/von/generate')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        response: 'Done',
                        llm_debug: { model: 'gpt-5.2' }
                    })
                });
            }

            return Promise.resolve({ ok: true, json: async () => ({}) });
        });

        document.getElementById('promptInput').value = 'first prompt';
        await expect(sendMessage()).resolves.toBeUndefined();

        document.getElementById('promptInput').value = 'second prompt';
        await expect(sendMessage()).resolves.toBeUndefined();

        const retainedCards = Array.from(document.querySelectorAll('.thinking-card-inline-slot .thinking-card-wrapper'));
        expect(retainedCards).toHaveLength(2);
        retainedCards.forEach((card) => {
            const toggleButton = card.querySelector('[data-thinking-role="toggle"]');
            expect(toggleButton.getAttribute('aria-expanded')).toBe('false');
        });
    });

    test('supports keyboard resizing on retained thinking cards within bounds', async () => {
        const { getUserContext } = require('../apiService.js');
        getUserContext.mockReturnValue({
            user_id: 'user',
            org_id: 'org',
            language: 'en-NZ',
            gmail_profile: null
        });

        global.fetch = jest.fn((url) => {
            if (typeof url === 'string' && url.startsWith('/api/settings/')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ show_tool_use_during_thinking: true })
                });
            }

            if (typeof url === 'string' && url.startsWith('/von/progress/')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        status: 'completed',
                        phase: 'tool_execute',
                        phase_label: 'Executing tools',
                        tool: 'search_knowledge_base',
                        result_summary: 'Completed'
                    })
                });
            }

            if (typeof url === 'string' && url.startsWith('/von/history/length')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ history_length: 0, authenticated: true })
                });
            }

            if (typeof url === 'string' && url.startsWith('/von/generate')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        response: 'Done',
                        llm_debug: { model: 'gpt-5.2' }
                    })
                });
            }

            return Promise.resolve({ ok: true, json: async () => ({}) });
        });

        document.getElementById('promptInput').value = 'resize prompt';
        await expect(sendMessage()).resolves.toBeUndefined();

        const retained = getRetainedThinkingCardElements();
        retained.toggleButton.click();

        expect(retained.detail.style.height).toBe('220px');
        expect(retained.sizeDecreaseButton.disabled).toBe(false);
        expect(retained.sizeIncreaseButton.disabled).toBe(false);

        retained.sizeIncreaseButton.click();
        expect(retained.detail.style.height).toBe('300px');
        expect(retained.sizeDecreaseButton.disabled).toBe(false);

        retained.sizeIncreaseButton.click();
        retained.sizeIncreaseButton.click();
        retained.sizeIncreaseButton.click();
        retained.sizeIncreaseButton.click();
        expect(retained.detail.style.height).toBe('520px');
        expect(retained.sizeIncreaseButton.disabled).toBe(true);

        retained.sizeDecreaseButton.click();
        retained.sizeDecreaseButton.click();
        retained.sizeDecreaseButton.click();
        retained.sizeDecreaseButton.click();
        retained.sizeDecreaseButton.click();
        expect(retained.detail.style.height).toBe('120px');
        expect(retained.sizeDecreaseButton.disabled).toBe(true);
    });
});

describe('active thinking card manual resize persistence', () => {
    let originalResizeObserver;

    beforeEach(() => {
        originalResizeObserver = global.ResizeObserver;
        global.ResizeObserver = undefined;
        __testOnly_setThinkingCardRequests(null, null);
        document.body.innerHTML = `
            <div id="scrollableField"></div>
            <div class="thinking-card-wrapper" id="thinkingCardWrapper" aria-hidden="false">
                <div class="thinking-card" role="status" aria-live="polite">
                    <div class="thinking-card-header" id="loadingIndicator" data-thinking-role="header">
                        <span class="thinking-card-phase loading-indicator-text" data-thinking-role="phase">Thinking...</span>
                        <span id="thinkingCardStatusBadge" class="thinking-card-status active" data-thinking-role="status" aria-hidden="true">Active</span>
                        <span class="thinking-card-meta" id="thinkingCardMeta" data-thinking-role="meta"></span>
                        <button id="thinkingCardToggleButton" type="button" data-thinking-role="toggle" aria-hidden="false" aria-expanded="true" aria-controls="loadingIndicatorDetail" aria-label="Collapse thinking details" title="Collapse thinking details">
                            <span class="thinking-card-toggle-icon" aria-hidden="true">⌄</span>
                            <span class="visually-hidden">Toggle thinking details</span>
                        </button>
                        <button type="button" class="thinking-card-size-button" data-thinking-role="size-decrease" aria-hidden="false">−</button>
                        <button type="button" class="thinking-card-size-button" data-thinking-role="size-increase" aria-hidden="false">+</button>
                        <button id="retryThinkingButton" type="button" data-thinking-role="retry" aria-hidden="true">Retry</button>
                        <button id="copyThinkingDiagnosticsButton" type="button" data-thinking-role="copy" aria-hidden="false">Copy diagnostic snapshot</button>
                        <button id="abortButton" type="button" data-thinking-role="abort" aria-hidden="false"></button>
                    </div>
                    <div class="thinking-card-body" id="loadingIndicatorDetail" data-thinking-role="detail" aria-live="polite"></div>
                </div>
            </div>
            <button id="sendButton"></button>
            <textarea id="promptInput"></textarea>
            <input type="checkbox" id="annotationToggle" />
        `;
    });

    afterEach(() => {
        global.ResizeObserver = originalResizeObserver;
        __testOnly_setThinkingCardRequests(null, null);
        jest.restoreAllMocks();
    });

    function createActiveThinkingRequest() {
        return {
            latestProgress: {
                status: 'pending',
                phase: 'tool_execute',
                phase_label: 'Executing tools'
            },
            activityHistory: [{
                sequenceNo: 1,
                label: 'Tool call: search_knowledge_base',
                detail: 'Searching indexed knowledge',
                state: 'pending',
                status: 'tool_call_start',
                stage: 'tool_execute',
                eventKind: 'tool_call_start',
                groupCount: 1
            }]
        };
    }

    test('starts tall enough for the initial thinking-card content', () => {
        const request = createActiveThinkingRequest();
        __testOnly_setThinkingCardRequests(request, null);

        const detail = document.getElementById('loadingIndicatorDetail');
        Object.defineProperty(detail, 'scrollHeight', {
            configurable: true,
            value: 360
        });

        __testOnly_refreshThinkingCardProgressUi(request);

        expect(request.thinkingCardBodyHeightPx).toBe(360);
        expect(detail.style.height).toBe('360px');
    });

    test('keeps a manually dragged active thinking-card height across live refreshes', () => {
        const request = createActiveThinkingRequest();
        __testOnly_setThinkingCardRequests(request, null);

        __testOnly_refreshThinkingCardProgressUi(request);
        __testOnly_bindThinkingCardControls();

        const wrapper = document.getElementById('thinkingCardWrapper');
        const detail = document.getElementById('loadingIndicatorDetail');
        expect(wrapper.classList.contains('has-tools')).toBe(true);

        detail.style.height = '360px';
        detail.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
        expect(request.thinkingCardBodyHeightPx).toBe(360);

        request.activityHistory = [
            ...request.activityHistory,
            {
                sequenceNo: 2,
                label: 'Tool call completed: search_knowledge_base',
                detail: 'Found 4 relevant results',
                state: 'success',
                status: 'tool_invoked',
                stage: 'tool_execute',
                eventKind: 'tool_invoked',
                groupCount: 1
            }
        ];

        __testOnly_refreshThinkingCardProgressUi(request);

        expect(request.thinkingCardBodyHeightPx).toBe(360);
        expect(detail.style.height).toBe('360px');
    });

    test('clamps manually dragged active thinking-card heights to explicit bounds', () => {
        const request = createActiveThinkingRequest();
        __testOnly_setThinkingCardRequests(request, null);

        __testOnly_refreshThinkingCardProgressUi(request);

        const detail = document.getElementById('loadingIndicatorDetail');

        detail.style.height = '80px';
        expect(__testOnly_persistThinkingCardBodyHeightFromDom(request)).toBe(120);
        expect(request.thinkingCardBodyHeightPx).toBe(120);
        expect(detail.style.height).toBe('120px');

        detail.style.height = '800px';
        expect(__testOnly_persistThinkingCardBodyHeightFromDom(request)).toBe(520);
        expect(request.thinkingCardBodyHeightPx).toBe(520);
        expect(detail.style.height).toBe('520px');
    });
});

describe('copy diagnostics button visibility on preserved finished card', () => {
    beforeEach(() => {
        jest.useFakeTimers();
        __testOnly_setThinkingCardRequests(null, null);
        document.body.innerHTML = `
            <div id="scrollableField"></div>
            <div class="thinking-card-wrapper" id="thinkingCardWrapper" aria-hidden="true">
                <div class="thinking-card" role="status" aria-live="polite">
                    <div class="thinking-card-header" id="loadingIndicator" data-thinking-role="header">
                        <span class="thinking-card-phase loading-indicator-text" data-thinking-role="phase">Thinking...</span>
                        <span id="thinkingCardStatusBadge" class="thinking-card-status active" data-thinking-role="status" aria-hidden="true">Active</span>
                        <span class="thinking-card-meta" id="thinkingCardMeta" data-thinking-role="meta"></span>
                        <button id="thinkingCardToggleButton" type="button" data-thinking-role="toggle" aria-hidden="true" aria-expanded="true" aria-controls="loadingIndicatorDetail" aria-label="Collapse thinking details" title="Collapse thinking details">
                            <span class="thinking-card-toggle-icon" aria-hidden="true">⌄</span>
                            <span class="visually-hidden">Toggle thinking details</span>
                        </button>
                        <button type="button" class="thinking-card-size-button" data-thinking-role="size-decrease" aria-hidden="true">−</button>
                        <button type="button" class="thinking-card-size-button" data-thinking-role="size-increase" aria-hidden="true">+</button>
                        <button id="retryThinkingButton" type="button" data-thinking-role="retry" aria-hidden="true">Retry</button>
                        <button id="copyThinkingDiagnosticsButton" type="button" data-thinking-role="copy" aria-hidden="true">Copy diagnostic snapshot</button>
                        <button id="abortButton" type="button" data-thinking-role="abort" aria-hidden="true"></button>
                    </div>
                    <div class="thinking-card-body" id="loadingIndicatorDetail" data-thinking-role="detail" aria-live="polite"></div>
                </div>
            </div>
            <button id="sendButton"></button>
            <textarea id="promptInput"></textarea>
            <input type="checkbox" id="annotationToggle" />
        `;
    });

    afterEach(() => {
        jest.useRealTimers();
        jest.restoreAllMocks();
        __testOnly_setThinkingCardRequests(null, null);
    });

    test('copy diagnostics button remains visible on preserved finished card (JVNAUTOSCI-1431)', () => {
        const copyBtn = document.getElementById('copyThinkingDiagnosticsButton');
        const toggleBtn = document.getElementById('thinkingCardToggleButton');

        // While thinking — both visible
        __testOnly_setThinkingState(true, {});
        expect(copyBtn.getAttribute('aria-hidden')).toBe('false');
        expect(toggleBtn.getAttribute('aria-hidden')).toBe('false');

        // Finished with preserveFinishedCard — both should stay visible
        __testOnly_setThinkingState(false, {}, { preserveFinishedCard: true });
        expect(copyBtn.getAttribute('aria-hidden')).toBe('false');
        expect(toggleBtn.getAttribute('aria-hidden')).toBe('false');

        // Finished without preserveFinishedCard — both should hide
        __testOnly_setThinkingState(false, {});
        expect(copyBtn.getAttribute('aria-hidden')).toBe('true');
        expect(toggleBtn.getAttribute('aria-hidden')).toBe('true');
    });

    test('copy diagnostics button resets text only when fully dismissed', () => {
        const copyBtn = document.getElementById('copyThinkingDiagnosticsButton');

        // Simulate a successful copy feedback state
        copyBtn.textContent = '✓ Copied';
        copyBtn.classList.add('copy-json-copied');
        copyBtn.setAttribute('title', 'Copied to clipboard');
        copyBtn.setAttribute('aria-label', 'Copied to clipboard');

        // Preserved finished card should keep the feedback text
        __testOnly_setThinkingState(false, {}, { preserveFinishedCard: true });
        expect(copyBtn.textContent).toBe('✓ Copied');
        expect(copyBtn.classList.contains('copy-json-copied')).toBe(true);

        // Full dismissal should reset
        __testOnly_setThinkingState(false, {});
        expect(copyBtn.textContent).toBe('Copy diagnostic snapshot');
        expect(copyBtn.getAttribute('title')).toBe('Copy diagnostic snapshot');
        expect(copyBtn.getAttribute('aria-label')).toBe('Copy diagnostic snapshot');
        expect(copyBtn.classList.contains('copy-json-copied')).toBe(false);
    });

    test('copy diagnostics button uses shared copied-state feedback after success (JVNAUTOSCI-1458)', async () => {
        const copyBtn = document.getElementById('copyThinkingDiagnosticsButton');
        const writeText = jest.fn().mockResolvedValue(undefined);
        Object.assign(navigator, {
            clipboard: { writeText }
        });

        const copied = await __testOnly_copyActiveThinkingDiagnostics(copyBtn, {
            clientRequestId: 'request-1458',
            thinkingCardMode: 'debug',
            promptRaw: 'diagnose this',
            thinkingStartedAtMs: Date.now() - 250,
            latestProgress: null,
            activityHistory: [],
            progressEvents: [],
            phaseHistory: [],
            workflowDiscovery: null,
            workflowStagePath: null
        });

        expect(copied).toBe(true);
        const copiedPayload = JSON.parse(writeText.mock.calls[0][0]);
        expect(copiedPayload.schema_version).toBe('turn_live_progress_locator.v1');
        expect(copiedPayload.request_id).toBe('request-1458');
        expect(copiedPayload.thinking_card_mode).toBeUndefined();
        expect(copiedPayload.mcp_access).toEqual({});
        expect(copiedPayload.retrieval_status).toBe(
            'server_delegation_unavailable'
        );
        expect(copyBtn.textContent).toBe('✓ Copied');
        expect(copyBtn.classList.contains('copy-json-copied')).toBe(true);
        expect(copyBtn.classList.contains('success-feedback')).toBe(false);
        expect(copyBtn.getAttribute('title')).toBe('Copied to clipboard');
        expect(copyBtn.getAttribute('aria-label')).toBe('Copied to clipboard');

        jest.advanceTimersByTime(2300);
        expect(copyBtn.textContent).toBe('Copy diagnostic snapshot');
        expect(copyBtn.classList.contains('copy-json-copied')).toBe(false);
    });

    test('copy diagnostics button uses the preserved finished card when no active request exists', async () => {
        const copyBtn = document.getElementById('copyThinkingDiagnosticsButton');
        const writeText = jest.fn().mockResolvedValue(undefined);
        Object.assign(navigator, {
            clipboard: { writeText }
        });

        const finishedRequest = {
            clientRequestId: 'request-preserved',
            promptRaw: 'diagnose this',
            thinkingStartedAtMs: Date.now() - 250,
            latestProgress: {
                status: 'completed',
                phase_label: 'Turn completed',
                result_summary: 'Response generated',
                sequence_no: 3,
                updated_at_epoch: 1003,
                elapsed_ms: 250
            },
            activityHistory: [],
            progressEvents: [],
            phaseHistory: [],
            workflowDiscovery: null,
            workflowStagePath: null,
            stageDiagnostics: []
        };

        __testOnly_setThinkingCardRequests(null, finishedRequest);
        __testOnly_setThinkingState(false, finishedRequest, { preserveFinishedCard: true });

        const copied = await __testOnly_copyActiveThinkingDiagnostics(copyBtn);

        expect(copied).toBe(true);
        expect(writeText).toHaveBeenCalledTimes(1);
        expect(JSON.parse(writeText.mock.calls[0][0])).toEqual(expect.objectContaining({
            request_id: 'request-preserved'
        }));
    });

    test('diagnostics export snapshot uses the preserved finished card when no active request exists', () => {
        const finishedRequest = {
            clientRequestId: 'request-export',
            thinkingCardMode: 'expert',
            promptRaw: 'diagnose this',
            thinkingStartedAtMs: Date.now() - 250,
            latestProgress: {
                status: 'completed',
                phase_label: 'Turn completed',
                result_summary: 'Response generated',
                sequence_no: 4,
                updated_at_epoch: 1004,
                elapsed_ms: 250
            },
            activityHistory: [],
            progressEvents: [],
            phaseHistory: [],
            workflowDiscovery: null,
            workflowStagePath: null,
            stageDiagnostics: []
        };

        __testOnly_setThinkingCardRequests(null, finishedRequest);

        const payload = __testOnly_buildDiagnosticsExportRequestPayload();

        expect(payload.capture_scope).toBe('current_diagnostic_snapshot');
        expect(payload.thinking_card_mode).toBe('expert');
        expect(payload.diagnostics.active_thinking).toEqual(expect.objectContaining({
            request_id: 'request-export',
            thinking_card_mode: 'expert'
        }));
    });
});

describe('chat abort behaviour', () => {
    beforeEach(() => {
        document.body.innerHTML = `
            <div id="scrollableField"></div>
            <div id="loadingIndicator" aria-hidden="true"></div>
            <button id="sendButton"></button>
            <button id="abortButton" style="display:none" aria-hidden="true"></button>
            <textarea id="promptInput"></textarea>
            <input type="checkbox" id="annotationToggle" />
        `;
        __testOnly_setSessionTabsCache([
            {
                session_id: 'chat-abort-test-session',
                session_name: 'Chat abort test session',
                message_count: 0,
                is_completed: false
            }
        ]);
        __testOnly_setActiveChatSession('chat-abort-test-session', 'Chat abort test session');
        __testOnly_setDisplayedHistorySession('chat-abort-test-session');
    });

    afterEach(() => {
        jest.restoreAllMocks();
        delete global.fetch;
    });

    test('abort restores prompt text and re-enables sending', async () => {
        const { getUserContext } = require('../apiService.js');
        getUserContext.mockReturnValue({
            user_id: 'user',
            org_id: 'org',
            language: 'en-NZ',
            gmail_profile: null
        });

        const promptInput = document.getElementById('promptInput');
        promptInput.value = "since we'\n";
        promptInput.focus();
        try {
            promptInput.setSelectionRange(promptInput.value.length, promptInput.value.length);
        } catch (_) {
            // jsdom best-effort
        }

        const fetchCalls = [];
        let resolveQueueCreate = null;

        global.fetch = jest.fn((url, options = {}) => {
            fetchCalls.push({ url, options });
            if (url === '/von/api/chat_prompt_queue' && options.method === 'POST') {
                return new Promise((resolve) => {
                    resolveQueueCreate = () => resolve({
                        ok: true,
                        status: 201,
                        json: async () => ({
                            success: true,
                            item: {
                                queue_id: 'queue-aborted-before-dispatch',
                                prompt_raw: "since we'\n",
                                session_id: 'chat-abort-test-session',
                                status: 'queued'
                            }
                        })
                    });
                });
            }
            if (
                url === '/von/api/chat_prompt_queue/queue-aborted-before-dispatch'
                && options.method === 'DELETE'
            ) {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    json: async () => ({ success: true })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/history/length')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ history_length: 0, authenticated: true })
                });
            }

            if (typeof url === 'string' && url.startsWith('/von/generate')) {
                throw new Error('aborted pre-dispatch prompt must not generate');
            }

            return Promise.resolve({ ok: true, json: async () => ({}) });
        });

        const sendPromise = sendMessage();

        expect(document.getElementById('sendButton').disabled).toBe(false);
        expect(document.getElementById('sendButton').textContent).toBe('Queue Prompt');
        expect(document.getElementById('abortButton').getAttribute('aria-hidden')).toBe('false');

        document.getElementById('abortButton').click();
        expect(resolveQueueCreate).not.toBeNull();
        resolveQueueCreate();

        // Let abort propagate through promise chain
        await new Promise((r) => setTimeout(r, 0));

        expect(fetchCalls.some(({ url }) => url === '/von/generate')).toBe(false);
        expect(fetchCalls.some(({ url, options }) => (
            url === '/von/api/chat_prompt_queue/queue-aborted-before-dispatch'
            && options.method === 'DELETE'
        ))).toBe(true);
        expect(document.getElementById('sendButton').disabled).toBe(false);
        expect(document.getElementById('abortButton').getAttribute('aria-hidden')).toBe('true');
        expect(promptInput.value).toBe("since we'\n");

        // Ensure the sendMessage promise resolves without throwing
        await expect(sendPromise).resolves.toBeUndefined();
    });
});

describe('chat request resource-scope isolation', () => {
    beforeEach(() => {
        document.body.innerHTML = `
            <div id="scrollableField"></div>
            <div id="loadingIndicator" aria-hidden="true"></div>
            <button id="sendButton"></button>
            <button id="abortButton" style="display:none" aria-hidden="true"></button>
            <textarea id="promptInput"></textarea>
            <input type="checkbox" id="annotationToggle" />
        `;
        __testOnly_setSessionTabsCache([
            {
                session_id: 'chat-profile-isolation-session',
                session_name: 'Profile isolation',
                message_count: 0,
                is_completed: false
            }
        ]);
        __testOnly_setActiveChatSession(
            'chat-profile-isolation-session',
            'Profile isolation'
        );
        __testOnly_setDisplayedHistorySession('chat-profile-isolation-session');
    });

    afterEach(() => {
        jest.restoreAllMocks();
        delete global.fetch;
    });

    test('omits a stale browser Settings Gmail profile from an ordinary generate request', async () => {
        const { getUserContext } = require('../apiService.js');
        getUserContext.mockReturnValue({
            user_id: 'user',
            org_id: 'org',
            language: 'en-NZ',
            gmail_profile: 'stale-oauth-settings-profile'
        });
        document.getElementById('promptInput').value = 'Could you check recent email?';

        let generateBody = null;
        global.fetch = jest.fn((url, options = {}) => {
            if (typeof url === 'string' && url.startsWith('/von/generate')) {
                generateBody = JSON.parse(options.body || '{}');
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ response: 'Done.' })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/history/length')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ history_length: 0, authenticated: true })
                });
            }
            return Promise.resolve({ ok: true, json: async () => ({}) });
        });

        await expect(sendMessage()).resolves.toBeUndefined();

        expect(generateBody).toEqual(expect.objectContaining({
            prompt: 'Could you check recent email?',
            user_id: 'user',
            org_id: 'org',
            language: 'en-NZ',
            skip_buttonify: false
        }));
        expect(generateBody).not.toHaveProperty('gmail_profile');
    });
});

describe('chat session composer state', () => {
    function renderSessionComposerDom() {
        document.body.innerHTML = `
            <div id="chatTab" class="tab-content active"></div>
            <div id="chatSessionTabs"></div>
            <div id="chatSessionCount"></div>
            <div id="chatSessionMetadata"></div>
            <div id="workflowStatusPanel"></div>
            <div id="workflowStatusBody"></div>
            <div id="historyBanner" class="hidden"></div>
            <span id="historyBannerText"></span>
            <button id="loadOlderHistoryBtn" type="button"></button>
            <div id="scrollableField"></div>
            <div class="thinking-card-wrapper" id="thinkingCardWrapper" aria-hidden="true">
                <div class="thinking-card">
                    <div id="loadingIndicator" data-thinking-role="header"></div>
                    <div id="loadingIndicatorDetail" data-thinking-role="detail"></div>
                </div>
            </div>
            <button id="sendButton" type="button"></button>
            <button id="resetButton" type="button"></button>
            <button id="abortButton" type="button" aria-hidden="true"></button>
            <textarea id="promptInput" class="prompt-input"></textarea>
        `;
    }

    beforeEach(() => {
        renderSessionComposerDom();
        __testOnly_setThinkingCardRequests(null, null);
        __testOnly_setActiveChatSession(null, null);
        __testOnly_setSessionTabsCache([]);

        const { getUserContext } = require('../apiService.js');
        getUserContext.mockReset();
        getUserContext.mockReturnValue({
            user_id: 'user',
            org_id: 'org',
            language: 'en-NZ',
            gmail_profile: null
        });
    });

    afterEach(() => {
        __testOnly_setThinkingCardRequests(null, null);
        __testOnly_setActiveChatSession(null, null);
        __testOnly_setSessionTabsCache([]);
        jest.restoreAllMocks();
        delete global.fetch;
    });

    test('no-store history must be fetched again even with unchanged turn counts', async () => {
        __testOnly_resetHistoryUiState();
        const sessions = ['protected-a', 'other-b'].map(session_id => ({
            session_id, message_count: 1, last_message_at: '2026-08-01T20:00:00Z'
        }));
        __testOnly_setSessionTabsCache(sessions);
        const marker = 'earlier protected response';
        let allowed = true;
        let reads = 0;
        global.fetch = jest.fn(async (url, options) => {
            const path = String(url);
            const response = (data, status = 200) => ({
                ok: status === 200, status,
                headers: new Headers({ 'Cache-Control': 'private, no-store' }),
                json: async () => data
            });
            if (path.startsWith('/von/api/session/set_chat_session')) {
                return response({ session_id: JSON.parse(options.body).session_id });
            }
            if (path.startsWith('/von/history?')) {
                const first = path.includes('protected-a');
                if (first) reads++;
                if (first && !allowed) return response({ error: 'Unavailable' }, 403);
                return response({
                    history: [{ role: 'user', content: first ? marker : 'other' }],
                    segments_returned: 1, total_segments: 1, has_more_history: false
                });
            }
            return response({ sessions, session_links: {} });
        });
        const field = document.getElementById('scrollableField');
        await switchToChatSession('protected-a');
        expect(field.textContent).toContain(marker);
        await switchToChatSession('other-b');
        expect(field.textContent).not.toContain(marker);
        const previous = reads;
        allowed = false;
        await switchToChatSession('protected-a');
        expect(field.textContent).not.toContain(marker);
        expect(reads).toBeGreaterThan(previous);
    });

    test('a late prior switch cannot replace a canonical empty selected session', async () => {
        jest.useFakeTimers();
        try {
            const staleSessionId = 'session-stale-populated';
            const emptySessionId = 'session-canonical-empty';
            const ok = (data) => ({
                ok: true,
                status: 200,
                json: async () => data
            });
            const carrier = (history, situation = null) => ({
                history,
                segments_returned: history.length > 0 ? 1 : 0,
                total_segments: history.length > 0 ? 1 : 0,
                has_more_history: false,
                conversation_situation: situation,
                conversation_observations: [],
                conversation_observation_state: {
                    schema_version: 'conversation_observation_state.v1',
                    retained_count: 0,
                    total_count: 0,
                    omitted_count: 0,
                    retention_limit: 12
                }
            });

            __testOnly_resetHistoryUiState();
            __testOnly_setActiveChatSession('session-origin', 'Origin');
            __testOnly_setSessionTabsCache([
                {
                    session_id: staleSessionId,
                    session_name: 'Populated',
                    message_count: 2,
                    last_message_at: '2026-08-01T20:00:00Z'
                },
                {
                    session_id: emptySessionId,
                    session_name: 'Empty',
                    message_count: 0,
                    last_message_at: '2026-08-01T20:01:00Z'
                }
            ]);
            __testOnly_setTranscriptTurns([
                { role: 'user', sender: 'User', message: 'STALE POPULATED TRANSCRIPT' }
            ]);
            document.getElementById('scrollableField').innerHTML =
                '<div class="message-container user-turn">STALE POPULATED TRANSCRIPT</div>';

            let releaseStaleSetSession;
            const historyUrls = [];

            global.fetch = jest.fn((url, options = {}) => {
                if (
                    typeof url === 'string'
                    && url.startsWith('/von/api/session/set_chat_session')
                ) {
                    const body = JSON.parse(options.body || '{}');
                    const response = ok({
                        session_id: body.session_id,
                        session_name: body.session_id === emptySessionId
                            ? 'Empty'
                            : 'Populated'
                    });
                    if (body.session_id === staleSessionId) {
                        return new Promise((resolve) => {
                            releaseStaleSetSession = () => resolve(response);
                        });
                    }
                    return Promise.resolve(response);
                }

                if (
                    typeof url === 'string'
                    && url.startsWith('/von/api/session/chat_session_links')
                ) {
                    return Promise.resolve(ok({ session_links: {} }));
                }

                if (typeof url === 'string' && url.startsWith('/von/history?')) {
                    historyUrls.push(url);
                    const sid = new URL(url, 'http://von.test')
                        .searchParams.get('session_id');
                    if (sid === staleSessionId) {
                        return Promise.resolve(ok(carrier([
                            {
                                role: 'user',
                                content: 'STALE POPULATED TRANSCRIPT',
                                timestamp: '2026-08-01T20:00:00Z'
                            }
                        ], {
                            text: 'Stale populated situation.',
                            revision: 1,
                            source: 'adaptive_turn'
                        })));
                    }
                    return Promise.resolve(ok(carrier([])));
                }

                if (
                    typeof url === 'string'
                    && url.startsWith('/von/api/session/context')
                ) {
                    return Promise.resolve(ok({
                        user_id: 'user',
                        organisation_id: 'org',
                        namespace: 'user@org'
                    }));
                }

                return Promise.resolve(ok({ sessions: [] }));
            });

            const staleSwitch = switchToChatSession(staleSessionId);
            expect(typeof releaseStaleSetSession).toBe('function');

            await expect(switchToChatSession(emptySessionId)).resolves.toEqual(
                expect.objectContaining({ ok: true })
            );

            let activeCarrier = __testOnly_buildConversationSituationExportPayload();
            expect(activeCarrier.session_id).toBe(emptySessionId);
            expect(activeCarrier.availability).toBe('ready');
            expect(activeCarrier.conversation_situation).toBeNull();
            expect(__testOnly_getConversationTranscriptTurnsSnapshot()).toEqual([]);
            expect(document.getElementById('scrollableField').textContent)
                .not.toContain('STALE POPULATED TRANSCRIPT');

            releaseStaleSetSession();
            await expect(staleSwitch).resolves.toEqual(
                expect.objectContaining({ ok: false, superseded: true })
            );

            activeCarrier = __testOnly_buildConversationSituationExportPayload();
            expect(activeCarrier.session_id).toBe(emptySessionId);
            expect(activeCarrier.conversation_situation).toBeNull();
            expect(__testOnly_getConversationTranscriptTurnsSnapshot()).toEqual([]);
            expect(document.getElementById('scrollableField').textContent)
                .not.toContain('STALE POPULATED TRANSCRIPT');
            expect(
                document.querySelector('.chat-session-tab.is-active')?.dataset.sessionId
            ).toBe(emptySessionId);
            expect(
                historyUrls.filter((url) => url.includes(`session_id=${staleSessionId}`))
            ).toHaveLength(0);
        } finally {
            jest.clearAllTimers();
            jest.useRealTimers();
        }
    });

    test('cancels optional transcript concept lookups before selecting another session', async () => {
        __testOnly_resetChatConceptMetaCaches();
        __testOnly_setActiveChatSession('session-1', 'Current');
        __testOnly_setSessionTabsCache([
            { session_id: 'session-1', session_name: 'Current', message_count: 1 },
            { session_id: 'session-2', session_name: 'Target', message_count: 0 }
        ]);

        const conceptRoot = document.createElement('div');
        conceptRoot.innerHTML = `
            ${Array.from({ length: 5 }, (_, index) => `
                <span class="vontology-cartouche" data-full-concept-id="#V#slow_concept_${index}">
                    <span class="vontology-cartouche-name"></span>
                    <span class="vontology-cartouche-kind"></span>
                </span>
            `).join('')}
        `;
        document.body.appendChild(conceptRoot);

        const conceptLookupSignals = [];
        global.fetch = jest.fn((url, options = {}) => {
            const requestUrl = String(url);
            if (requestUrl.startsWith('/vontology/api/vontology/node_content')) {
                conceptLookupSignals.push(options.signal);
                return new Promise((_, reject) => {
                    options.signal.addEventListener('abort', () => {
                        const error = new Error('aborted');
                        error.name = 'AbortError';
                        reject(error);
                    }, { once: true });
                });
            }
            if (requestUrl.startsWith('/von/api/session/set_chat_session')) {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    json: async () => ({ session_id: 'session-2', session_name: 'Target' })
                });
            }
            if (requestUrl.startsWith('/von/api/session/chat_session_links')) {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    json: async () => ({ session_links: {} })
                });
            }
            if (requestUrl.startsWith('/von/history?')) {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    json: async () => ({
                        history: [],
                        segments_returned: 0,
                        total_segments: 0,
                        total_messages: 0
                    })
                });
            }
            return Promise.resolve({ ok: true, status: 200, json: async () => ({}) });
        });

        __testOnly_hydrateChatConceptCartouches(conceptRoot);
        await Promise.resolve();
        await Promise.resolve();
        expect(conceptLookupSignals).toHaveLength(2);
        expect(conceptLookupSignals.every(signal => signal instanceof AbortSignal)).toBe(true);
        expect(conceptLookupSignals.every(signal => !signal.aborted)).toBe(true);

        await expect(switchToChatSession('session-2')).resolves.toEqual(
            expect.objectContaining({ ok: true })
        );

        expect(conceptLookupSignals).toHaveLength(2);
        expect(conceptLookupSignals.every(signal => signal.aborted)).toBe(true);
        expect(document.getElementById('scrollableField').textContent).not.toContain('Switching chat');
        __testOnly_resetChatConceptMetaCaches();
    });

    test('times out a stalled session selection and restores the prior conversation', async () => {
        jest.useFakeTimers();
        try {
            __testOnly_setActiveChatSession('session-1', 'Current');
            __testOnly_setSessionTabsCache([
                { session_id: 'session-1', session_name: 'Current', message_count: 1 },
                { session_id: 'session-2', session_name: 'Target', message_count: 0 }
            ]);

            let setSessionSignal = null;
            global.fetch = jest.fn((url, options = {}) => {
                const requestUrl = String(url);
                if (requestUrl.startsWith('/von/api/session/set_chat_session')) {
                    setSessionSignal = options.signal;
                    return new Promise((_, reject) => {
                        options.signal.addEventListener('abort', () => {
                            const error = new Error('aborted');
                            error.name = 'AbortError';
                            reject(error);
                        }, { once: true });
                    });
                }
                if (requestUrl.startsWith('/von/api/session/chat_session_links')) {
                    return Promise.resolve({
                        ok: true,
                        status: 200,
                        json: async () => ({ session_links: {} })
                    });
                }
                if (requestUrl.startsWith('/von/history?')) {
                    return Promise.resolve({
                        ok: true,
                        status: 200,
                        json: async () => ({
                            history: [{
                                role: 'user',
                                content: 'Cached prior transcript',
                                timestamp: '2026-08-30T20:00:00Z'
                            }],
                            segments_returned: 1,
                            total_segments: 1,
                            total_messages: 1
                        })
                    });
                }
                return Promise.resolve({ ok: true, status: 200, json: async () => ({}) });
            });

            await expect(__testOnly_loadChatHistory({ segments: 1 })).resolves.toBe(true);
            expect(document.getElementById('scrollableField').textContent)
                .toContain('Cached prior transcript');

            const switching = switchToChatSession('session-2', { requestTimeoutMs: 25 });
            await Promise.resolve();
            expect(setSessionSignal).toBeInstanceOf(AbortSignal);

            jest.advanceTimersByTime(25);
            await expect(switching).resolves.toEqual({
                ok: false,
                error: 'Conversation switch timed out.',
                retryable: true
            });

            expect(setSessionSignal.aborted).toBe(true);
            expect(__testOnly_buildConversationSituationExportPayload().session_id).toBe('session-1');
            expect(document.getElementById('scrollableField').textContent).not.toContain('Switching chat');
            expect(document.getElementById('scrollableField').textContent)
                .toContain('Cached prior transcript');
        } finally {
            jest.clearAllTimers();
            jest.useRealTimers();
        }
    });

    test('switching chat sessions keeps the originating request running in the background', async () => {
        const promptInput = document.getElementById('promptInput');
        initializePromptCartoucheOverlay(promptInput);

        const overlayContent = promptInput.parentElement.querySelector('.prompt-input-overlay-content');
        expect(overlayContent.textContent).toBe('');

        const abortController = new AbortController();
        const abortSpy = jest.spyOn(abortController, 'abort');

        __testOnly_setActiveChatSession('session-1', 'Current');
        __testOnly_setSessionTabsCache([
            { session_id: 'session-1', session_name: 'Current', message_count: 1, last_message_at: '2026-04-06T06:00:00Z' },
            { session_id: 'session-2', session_name: 'Target', message_count: 0, last_message_at: '2026-04-06T06:05:00Z' }
        ]);
        __testOnly_setThinkingCardRequests({
            abortController,
            sessionId: 'session-1',
            promptRaw: 'https://arxiv.org/abs/2411.04983',
            selectionStart: 31,
            selectionEnd: 31,
            clientRequestId: 'request-session-1',
            activityHistory: [],
            progressEvents: [],
            phaseHistory: [],
            stageDiagnostics: [],
            latestProgress: null,
            workflowStagePath: null,
            thinkingCardDisplayState: null
        }, null);

        global.fetch = jest.fn((url) => {
            if (typeof url === 'string' && url.startsWith('/von/api/session/set_chat_session')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ session_id: 'session-2', session_name: 'Target' })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/api/session/chat_session_links')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ session_links: {} })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/history?')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        history: [],
                        segments_returned: 1,
                        total_segments: 0,
                        total_messages: 0
                    })
                });
            }
            return Promise.resolve({ ok: true, json: async () => ({ sessions: [] }) });
        });

        await expect(switchToChatSession('session-2')).resolves.toEqual(
            expect.objectContaining({ ok: true })
        );

        const backgroundTab = document.querySelector('.chat-session-tab[data-session-id="session-1"]');
        expect(backgroundTab).not.toBeNull();
        expect(backgroundTab.classList.contains('has-background-request')).toBe(true);
        expect(abortSpy).not.toHaveBeenCalled();
        expect(document.getElementById('sendButton').textContent).toBe('Send Prompt');
        expect(promptInput.value).toBe('');
        expect(overlayContent.textContent).toBe('');
    });

    test('requests in different sessions overlap and remain pinned to their originating sessions', async () => {
        const promptInput = document.getElementById('promptInput');
        initializePromptCartoucheOverlay(promptInput);

        __testOnly_setActiveChatSession('session-1', 'Current');
        __testOnly_setSessionTabsCache([
            { session_id: 'session-1', session_name: 'Current', message_count: 1, last_message_at: '2026-04-06T06:00:00Z' },
            { session_id: 'session-2', session_name: 'Target', message_count: 0, last_message_at: '2026-04-06T06:05:00Z' }
        ]);

        let resolveFirstGenerate;
        const firstGeneratePromise = new Promise((resolve) => {
            resolveFirstGenerate = resolve;
        });
        const generateBodies = [];

        global.fetch = jest.fn((url, options = {}) => {
            if (typeof url === 'string' && url.startsWith('/api/settings/')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ show_tool_use_during_thinking: true })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/api/session/set_chat_session')) {
                const body = JSON.parse(options.body || '{}');
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        session_id: body.session_id,
                        session_name: body.session_id === 'session-2' ? 'Target' : 'Current'
                    })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/api/session/chat_session_links')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ session_links: {} })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/history?')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        history: [],
                        segments_returned: 1,
                        total_segments: 0,
                        total_messages: 0
                    })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/history/length')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ history_length: 0, session_count: 2, authenticated: true })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/progress/')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        status: 'completed',
                        phase: 'tool_execute',
                        phase_label: 'Executing tools',
                        tool: 'search_knowledge_base',
                        result_summary: 'Completed'
                    })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/generate')) {
                generateBodies.push(JSON.parse(options.body || '{}'));
                if (generateBodies.length === 1) {
                    return firstGeneratePromise;
                }
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        response: 'Queued session response',
                        llm_debug: { model: 'gpt-5.2' }
                    })
                });
            }
            return Promise.resolve({ ok: true, json: async () => ({}) });
        });

        promptInput.value = 'request for session 1';
        const firstSendPromise = sendMessage();
        await Promise.resolve();
        await Promise.resolve();

        await expect(switchToChatSession('session-2')).resolves.toEqual(
            expect.objectContaining({ ok: true })
        );

        promptInput.value = 'request for session 2';
        await expect(sendMessage()).resolves.toBeUndefined();

        // Session 2 starts before Session 1 resolves; neither conversation
        // enters the other's FIFO.
        expect(generateBodies).toHaveLength(2);
        expect(generateBodies[0].conversation_session_id).toBe('session-1');
        expect(generateBodies[1].conversation_session_id).toBe('session-2');
        expect(document.querySelector('.chat-task-queue-item')).toBeNull();

        await expect(switchToChatSession('session-1')).resolves.toEqual(
            expect.objectContaining({ ok: true })
        );

        resolveFirstGenerate({
            ok: true,
            json: async () => ({
                response: 'First session response',
                llm_debug: { model: 'gpt-5.2' }
            })
        });

        await firstSendPromise;
        await Promise.resolve();
        await Promise.resolve();
        await new Promise((resolve) => setTimeout(resolve, 0));
        await Promise.resolve();
        await Promise.resolve();

        expect(generateBodies).toHaveLength(2);
        expect(generateBodies[0].conversation_session_id).toBe('session-1');
        expect(generateBodies[1].conversation_session_id).toBe('session-2');
        expect(document.querySelector('.chat-session-tab.is-active')?.dataset.sessionId)
            .toBe('session-1');
        expect(document.getElementById('scrollableField').textContent).not.toContain('queued for session 2');
    });

    test('refresh adopts the most recent session when startup state has no active conversation', async () => {
        global.fetch = jest.fn((url) => {
            if (typeof url === 'string' && url.startsWith('/von/history/sessions')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        authenticated: true,
                        active_session_id: null,
                        sessions: [
                            {
                                session_id: 'session-recent',
                                session_name: 'Most recent',
                                message_count: 4,
                                last_message_at: '2026-04-13T05:00:00Z'
                            },
                            {
                                session_id: 'session-older',
                                session_name: 'Older',
                                message_count: 2,
                                last_message_at: '2026-04-10T05:00:00Z'
                            }
                        ]
                    })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/api/session/chat_session_links')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ session_links: {} })
                });
            }
            return Promise.resolve({ ok: true, json: async () => ({}) });
        });

        await expect(__testOnly_refreshChatSessionTabs()).resolves.toBeUndefined();

        const activeTab = document.querySelector(
            '.chat-session-tab[data-session-id="session-recent"]'
        );
        expect(activeTab).not.toBeNull();
        expect(activeTab.classList.contains('is-active')).toBe(true);
    });

    test('an unnamed conversation renders its date without an id label and remains selectable', async () => {
        // Keep both fixtures inside the recent-history window.
        jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-08-22T12:00:00Z'));
        global.fetch = jest.fn((url, options = {}) => {
            if (typeof url === 'string' && url.startsWith('/von/history/sessions')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        authenticated: true,
                        active_session_id: 'session-named',
                        sessions: [
                            {
                                session_id: 'session-named',
                                session_name: 'Named conversation',
                                message_count: 2,
                                last_message_at: '2026-08-21T18:35:00Z'
                            },
                            {
                                session_id: 'session-unnamed-12345678',
                                session_name: null,
                                message_count: 0,
                                created_at: '2026-08-21T18:30:00Z'
                            }
                        ]
                    })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/api/session/set_chat_session')) {
                const body = JSON.parse(options.body || '{}');
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ session_id: body.session_id, session_name: null })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/api/session/chat_session_links')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ session_links: {} })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/history?')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        history: [],
                        segments_returned: 1,
                        total_segments: 0,
                        total_messages: 0
                    })
                });
            }
            return Promise.resolve({ ok: true, json: async () => ({}) });
        });

        await expect(__testOnly_refreshChatSessionTabs()).resolves.toBeUndefined();

        const unnamedTab = document.querySelector(
            '.chat-session-tab[data-session-id="session-unnamed-12345678"]'
        );
        expect(unnamedTab).not.toBeNull();
        expect(unnamedTab.querySelector('.chat-session-tab-label')?.textContent).toBe('');
        expect(unnamedTab.querySelector('.chat-session-tab-meta')?.textContent?.trim())
            .not.toBe('');
        expect(unnamedTab.getAttribute('aria-label')).toMatch(/^Unnamed conversation,/);
        expect(unnamedTab.getAttribute('aria-label')).toContain('2026');
        expect(unnamedTab.textContent).not.toContain('session-');

        unnamedTab.click();
        await new Promise((resolve) => setTimeout(resolve, 0));
        await Promise.resolve();

        expect(document.querySelector('.chat-session-tab.is-active')?.dataset.sessionId)
            .toBe('session-unnamed-12345678');
    });

    test('new chat creates immediately without a native dialog and preserves the composer draft', async () => {
        const promptInput = document.getElementById('promptInput');
        initializePromptCartoucheOverlay(promptInput);
        promptInput.value = 'Move this draft into a new conversation';
        promptInput.dispatchEvent(new Event('input', { bubbles: true }));

        const createBodies = [];
        let created = false;
        let resolveCreate;
        let resolveStaleHistoryRefresh;
        let historyRequestCount = 0;
        const createResponse = new Promise((resolve) => {
            resolveCreate = resolve;
        });
        const staleHistoryRefreshResponse = new Promise((resolve) => {
            resolveStaleHistoryRefresh = resolve;
        });
        global.fetch = jest.fn((url, options = {}) => {
            if (typeof url === 'string' && url.startsWith('/von/history/sessions')) {
                historyRequestCount += 1;
                if (historyRequestCount === 2) {
                    return staleHistoryRefreshResponse;
                }
                const sessions = [
                    {
                        session_id: 'session-current',
                        session_name: 'Current chat',
                        message_count: 2,
                        last_message_at: '2026-04-13T05:00:00Z'
                    }
                ];
                if (created) {
                    sessions.unshift({
                        session_id: 'session-new',
                        session_name: null,
                        message_count: 0,
                        last_message_at: '2026-04-13T18:30:00Z'
                    });
                }
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        authenticated: true,
                        active_session_id: created ? 'session-new' : 'session-current',
                        sessions
                    })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/api/session/create_chat_session')) {
                createBodies.push(JSON.parse(options.body || '{}'));
                return createResponse;
            }
            if (typeof url === 'string' && url.startsWith('/von/api/session/chat_session_links')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ session_links: {} })
                });
            }
            return Promise.resolve({ ok: true, json: async () => ({ sessions: [] }) });
        });

        await expect(__testOnly_refreshChatSessionTabs()).resolves.toBeUndefined();
        const staleRefresh = __testOnly_refreshChatSessionTabs();
        await Promise.resolve();
        await Promise.resolve();
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(historyRequestCount).toBe(2);
        const promptSpy = jest.spyOn(window, 'prompt').mockImplementation(() => 'should not be used');
        const alertSpy = jest.spyOn(window, 'alert').mockImplementation(() => {});
        const newChatButton = document.querySelector('.chat-session-tab-new');

        newChatButton.click();
        newChatButton.click();

        expect(promptSpy).not.toHaveBeenCalled();
        expect(alertSpy).not.toHaveBeenCalled();
        expect(createBodies).toEqual([{}]);

        created = true;
        resolveCreate({
            ok: true,
            json: async () => ({
                session_id: 'session-new',
                session_name: null,
                history: []
            })
        });
        await new Promise((resolve) => setTimeout(resolve, 0));
        await Promise.resolve();

        resolveStaleHistoryRefresh({
            ok: true,
            json: async () => ({
                authenticated: true,
                active_session_id: 'session-current',
                sessions: [{
                    session_id: 'session-current',
                    session_name: 'Current chat',
                    message_count: 2,
                    last_message_at: '2026-04-13T05:00:00Z'
                }]
            })
        });
        await expect(staleRefresh).resolves.toBeUndefined();
        await new Promise((resolve) => setTimeout(resolve, 0));

        expect(promptInput.value).toBe('Move this draft into a new conversation');
        expect(document.activeElement).toBe(promptInput);
        const activeNewTab = document.querySelector('.chat-session-tab.is-active');
        expect(activeNewTab?.dataset.sessionId).toBe('session-new');
        expect(activeNewTab?.querySelector('.chat-session-tab-label')?.textContent).toBe('');
        expect(activeNewTab?.querySelector('.chat-session-tab-meta')?.textContent?.trim())
            .not.toBe('');
        expect(activeNewTab?.getAttribute('aria-label')).toMatch(/^Unnamed conversation,/);
        expect(activeNewTab?.textContent).not.toContain('session-');
    });

    test('send waits for an in-flight new chat and targets the created session once', async () => {
        const promptInput = document.getElementById('promptInput');
        initializePromptCartoucheOverlay(promptInput);
        promptInput.value = 'Send only in the new conversation';
        promptInput.dispatchEvent(new Event('input', { bubbles: true }));

        let created = false;
        let resolveCreate;
        const createResponse = new Promise((resolve) => {
            resolveCreate = resolve;
        });
        const generateBodies = [];

        global.fetch = jest.fn((url, options = {}) => {
            if (typeof url === 'string' && url.startsWith('/api/settings/')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ show_tool_use_during_thinking: true })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/history/sessions')) {
                const sessions = [{
                    session_id: 'session-current',
                    session_name: 'Current chat',
                    message_count: 2,
                    last_message_at: '2026-04-13T05:00:00Z'
                }];
                if (created) {
                    sessions.unshift({
                        session_id: 'session-new',
                        session_name: null,
                        message_count: 0,
                        last_message_at: '2026-04-13T18:30:00Z'
                    });
                }
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        authenticated: true,
                        active_session_id: created ? 'session-new' : 'session-current',
                        sessions
                    })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/api/session/create_chat_session')) {
                return createResponse;
            }
            if (typeof url === 'string' && url.startsWith('/von/api/session/chat_session_links')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ session_links: {} })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/progress/')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        status: 'completed',
                        phase: 'tool_execute',
                        phase_label: 'Executing tools',
                        result_summary: 'Completed'
                    })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/history/length')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        history_length: 1,
                        session_count: 2,
                        authenticated: true
                    })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/generate')) {
                generateBodies.push(JSON.parse(options.body || '{}'));
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        response: 'New conversation response',
                        session_id: 'session-new',
                        conversation_session_id: 'session-new',
                        conversation_session_name: null,
                        llm_debug: { model: 'gemma4:latest' }
                    })
                });
            }
            return Promise.resolve({ ok: true, json: async () => ({}) });
        });

        await expect(__testOnly_refreshChatSessionTabs()).resolves.toBeUndefined();
        document.getElementById('sendButton').innerHTML = '<svg></svg><span class="button-label sr-only">Send Prompt</span>';
        document.querySelector('.chat-session-tab-new').click();

        const sendButton = document.getElementById('sendButton');
        expect(sendButton.disabled).toBe(true);
        expect(sendButton.textContent).toBe('Creating conversation…');
        expect(sendButton.querySelector('svg')).not.toBeNull();
        expect(sendButton.getAttribute('aria-busy')).toBe('true');

        const sendPromise = sendMessage();
        await Promise.resolve();
        expect(generateBodies).toHaveLength(0);

        created = true;
        resolveCreate({
            ok: true,
            json: async () => ({
                session_id: 'session-new',
                session_name: null,
                history: []
            })
        });
        await expect(sendPromise).resolves.toBeUndefined();

        expect(generateBodies).toHaveLength(1);
        expect(generateBodies[0].conversation_session_id).toBe('session-new');
        expect(generateBodies[0].prompt).toBe('Send only in the new conversation');
        expect(document.querySelector('.chat-session-tab.is-active')?.dataset.sessionId)
            .toBe('session-new');
        expect(sendButton.disabled).toBe(false);
    });

    test('new chat reports creation failure without blocking the page', async () => {
        const promptInput = document.getElementById('promptInput');
        promptInput.value = 'Keep this draft';
        global.fetch = jest.fn((url) => {
            if (typeof url === 'string' && url.startsWith('/von/history/sessions')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        authenticated: true,
                        active_session_id: 'session-current',
                        sessions: [{
                            session_id: 'session-current',
                            session_name: 'Current chat',
                            message_count: 2,
                            last_message_at: '2026-04-13T05:00:00Z'
                        }]
                    })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/api/session/create_chat_session')) {
                return Promise.resolve({
                    ok: false,
                    json: async () => ({ error: 'Creation temporarily unavailable' })
                });
            }
            return Promise.resolve({ ok: true, json: async () => ({}) });
        });

        await expect(__testOnly_refreshChatSessionTabs()).resolves.toBeUndefined();
        const promptSpy = jest.spyOn(window, 'prompt').mockImplementation(() => 'should not be used');
        const alertSpy = jest.spyOn(window, 'alert').mockImplementation(() => {});

        document.querySelector('.chat-session-tab-new').click();
        const sendPromise = sendMessage();
        await expect(sendPromise).resolves.toBeUndefined();
        await new Promise((resolve) => setTimeout(resolve, 0));

        expect(promptSpy).not.toHaveBeenCalled();
        expect(alertSpy).not.toHaveBeenCalled();
        expect(document.querySelector('.toast-error')?.textContent)
            .toBe('Creation temporarily unavailable');
        expect(promptInput.value).toBe('Keep this draft');
        expect(document.querySelector('.chat-session-tab.is-active')?.dataset.sessionId)
            .toBe('session-current');
        expect(global.fetch.mock.calls.some(([url]) => (
            typeof url === 'string' && url.startsWith('/von/generate')
        ))).toBe(false);
    });

    test('first send without an active conversation creates a real session before generate', async () => {
        const promptInput = document.getElementById('promptInput');
        initializePromptCartoucheOverlay(promptInput);
        promptInput.value = 'First prompt in a fresh window';

        const createBodies = [];
        const generateBodies = [];

        global.fetch = jest.fn((url, options = {}) => {
            if (typeof url === 'string' && url.startsWith('/api/settings/')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ show_tool_use_during_thinking: true })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/history/sessions')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        authenticated: true,
                        active_session_id: null,
                        sessions: []
                    })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/api/session/create_chat_session')) {
                createBodies.push(JSON.parse(options.body || '{}'));
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        session_id: 'session-created-first-send',
                        session_name: null,
                        history: []
                    })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/api/session/chat_session_links')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ session_links: {} })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/progress/')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        status: 'completed',
                        phase: 'tool_execute',
                        phase_label: 'Executing tools',
                        result_summary: 'Completed'
                    })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/history/length')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        history_length: 1,
                        session_count: 1,
                        authenticated: true
                    })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/generate')) {
                generateBodies.push(JSON.parse(options.body || '{}'));
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        response: 'Created session response',
                        session_id: 'session-created-first-send',
                        conversation_session_id: 'session-created-first-send',
                        conversation_session_name: null,
                        llm_debug: { model: 'gpt-5.2' }
                    })
                });
            }
            return Promise.resolve({ ok: true, json: async () => ({}) });
        });

        await expect(sendMessage()).resolves.toBeUndefined();

        expect(createBodies).toHaveLength(1);
        expect(generateBodies).toHaveLength(1);
        expect(generateBodies[0].conversation_session_id).toBe(
            'session-created-first-send'
        );
    });

    test('creating a new chat session clears the composer overlay as well as the textarea value', async () => {
        const promptInput = document.getElementById('promptInput');
        initializePromptCartoucheOverlay(promptInput);

        promptInput.value = 'Draft text to clear';
        promptInput.dispatchEvent(new Event('input', { bubbles: true }));

        const overlayContent = promptInput.parentElement.querySelector('.prompt-input-overlay-content');
        expect(overlayContent.textContent).toContain('Draft text to clear');

        global.fetch = jest.fn((url) => {
            if (typeof url === 'string' && url.startsWith('/von/api/session/create_chat_session')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        session_id: 'session-new',
                        session_name: 'New chat',
                        history: []
                    })
                });
            }
            if (typeof url === 'string' && url.startsWith('/von/api/session/chat_session_links')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ session_links: {} })
                });
            }
            return Promise.resolve({ ok: true, json: async () => ({ sessions: [] }) });
        });

        await expect(__testOnly_createChatSession('New chat')).resolves.toEqual(
            expect.objectContaining({ session_id: 'session-new' })
        );

        expect(promptInput.value).toBe('');
        expect(overlayContent.textContent).toBe('');
    });

    test('does not call generate when local premium is disabled and no Ollama model is selected', async () => {
        try {
            localStorage.setItem('von:localModelPreference', JSON.stringify({
                schemaVersion: 'localModelPreference.v1',
                activeSource: 'ollama',
                openaiModel: 'gpt-5.4-mini',
                ollamaSelection: null,
            }));
            __testOnly_setActiveChatSession('session-local-model', 'Local model session');
            const promptInput = document.getElementById('promptInput');
            promptInput.value = 'Summarise today';
            global.fetch = jest.fn();

            await expect(sendMessage()).resolves.toBeUndefined();

            expect(global.fetch).not.toHaveBeenCalled();
            expect(promptInput.value).toBe('Summarise today');
            expect(document.body.textContent).toContain(
                'No usable model configured. Choose an Ollama model in Settings or enable premium model use.'
            );
        } finally {
            localStorage.removeItem('von:localModelPreference');
        }
    });
});

describe('chat cartouche hydration retries', () => {
    beforeEach(() => {
        jest.useFakeTimers();
        __testOnly_resetChatConceptMetaCaches();
        document.body.innerHTML = `
            <div id="root">
                <button class="vontology-cartouche" data-full-concept-id="#V#literary_work">
                    <span class="vontology-cartouche-name">#V#literary_work</span>
                    <span class="vontology-cartouche-id">#V#literary_work</span>
                    <span class="vontology-cartouche-kind type">Type</span>
                </button>
            </div>
        `;
    });

    afterEach(() => {
        jest.useRealTimers();
        jest.restoreAllMocks();
        delete global.fetch;
    });

    async function flushMicrotasks() {
        for (let index = 0; index < 6; index += 1) {
            await Promise.resolve();
        }
    }

    test('auto-rehydrates after initial provisional lookup', async () => {
        const fullId = '#V#literary_work';
        let nodeContentCalls = 0;

        global.fetch = jest.fn((url) => {
            if (typeof url === 'string' && url.startsWith('/vontology/api/vontology/node_content')) {
                nodeContentCalls += 1;
                if (nodeContentCalls === 1) {
                    return Promise.resolve({ ok: false, status: 404 });
                }
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ display_name: 'Literary Work', kind: 'type' })
                });
            }

            if (typeof url === 'string' && url.startsWith('/vontology/api/vontology/search')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ results: [{ id: fullId, kind: 'type' }] })
                });
            }

            return Promise.resolve({ ok: true, json: async () => ({}) });
        });

        const root = document.getElementById('root');
        __testOnly_hydrateChatConceptCartouches(root);
        await flushMicrotasks();

        const nameEl = document.querySelector('.vontology-cartouche-name');
        expect(nameEl.textContent).toBe(fullId);

        jest.advanceTimersByTime(300);
        await flushMicrotasks();

        expect(nameEl.textContent).toBe('Literary Work');
    });
});

describe('chat message layout hooks', () => {
    beforeEach(() => {
        document.body.innerHTML = `
            <div id="chatTab">
                <div class="content-wrapper">
                    <div id="scrollableField"></div>
                </div>
            </div>
        `;
        __testOnly_clearLlmDebugData();
    });

    test('renders assistant turns with chat layout classes for wide wrapping', () => {
        __testOnly_appendMessage(
            'Von',
            'A recommendation with a very long title and a long explanation body.',
            'turn-assistant-layout'
        );

        const messageContainer = document.querySelector('.message-container.assistant-turn');
        expect(messageContainer).toBeTruthy();
        expect(messageContainer.querySelector('.message-body')).toBeTruthy();
        expect(messageContainer.querySelector('.message-header')).toBeTruthy();
        expect(messageContainer.querySelector('.chat-message-controls')).toBeTruthy();
        expect(messageContainer.querySelector('.chat-message-text')).toBeTruthy();
    });

    test('renders user turns with the shared message header/text layout hooks', () => {
        __testOnly_appendMessage(
            'User',
            'A user prompt containing a long inline concept reference.',
            'turn-user-layout'
        );

        const messageContainer = document.querySelector('.message-container.user-turn');
        expect(messageContainer).toBeTruthy();
        expect(messageContainer.querySelector('.message-header')).toBeTruthy();
        expect(messageContainer.querySelector('.chat-message-text')).toBeTruthy();
    });
});

describe('turn reference context menu', () => {
    const flushMicrotasks = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
    test('copies stored sources and preserves keyboard and native interactions', async () => {
        const { postJson } = require('../apiService.js');
        const reference = '#V#conversation_fixture_turn_612d73746f726564';
        postJson.mockResolvedValue({ success: true, concept_reference: reference });
        const writeText = jest.fn().mockResolvedValue(undefined);
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
        const previousMenu = document.querySelector('.chat-session-menu');
        document.body.innerHTML = '<div id="scrollableField"></div>';
        if (previousMenu) document.body.appendChild(previousMenu);
        __testOnly_setActiveChatSession('source-session', 'Source');
        for (const [sender, turnId] of [['User', 'u-stored'], ['Von', 'a-stored']]) {
            __testOnly_appendMessage(sender, 'Saved text', turnId, false, true);
            const turn = document.querySelector(`[data-turn-id="${turnId}"]`);
            const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 30, clientY: 40 });
            turn.querySelector('.chat-message-text').dispatchEvent(event);
            expect(event.defaultPrevented).toBe(true);
            const item = document.querySelector('.chat-session-menu [role="menuitem"]');
            expect(item.textContent).toBe('Copy turn reference');
            expect(document.activeElement).toBe(item);
            __testOnly_setActiveChatSession('other-session', 'Other');
            item.click();
            await flushMicrotasks();
            expect(postJson).toHaveBeenLastCalledWith('/von/api/session/conversation_reference', {
                session_id: 'source-session', metadata_only: true, turn_id: turnId
            });
            expect(writeText).toHaveBeenLastCalledWith(reference);
            expect(document.activeElement).toBe(turn);
            __testOnly_setActiveChatSession('source-session', 'Source');
        }
        const turn = document.querySelector('[data-turn-id="a-stored"]');
        turn.dispatchEvent(new KeyboardEvent('keydown', { key: 'F10', shiftKey: true, bubbles: true, cancelable: true }));
        expect(document.querySelector('.chat-session-menu').classList.contains('open')).toBe(true);
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        expect(document.activeElement).toBe(turn);
        const link = document.createElement('a');
        link.href = '#example';
        turn.appendChild(link);
        const nativeMenu = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
        link.dispatchEvent(nativeMenu);
        expect(nativeMenu.defaultPrevented).toBe(false);
        const selection = window.getSelection();
        turn.querySelector('.chat-message-text').textContent = 'Selected answer';
        selection.selectAllChildren(turn.querySelector('.chat-message-text'));
        expect(selection.toString()).toBe('Selected answer');
        const selectedMenu = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
        turn.dispatchEvent(selectedMenu);
        expect(selectedMenu.defaultPrevented).toBe(false);
        selection.removeAllRanges();
        const copies = writeText.mock.calls.length;
        postJson.mockResolvedValue({ success: false });
        turn.querySelector('.conversation-turn-copy').click();
        await flushMicrotasks();
        expect(writeText).toHaveBeenCalledTimes(copies);
        __testOnly_setActiveChatSession(null, null);
    });
});

describe('relation truth-state display elements', () => {
    beforeEach(() => {
        const { createVontologyCartouche, normalisePotentialConceptId } = require('../utils/textDecorator.js');
        createVontologyCartouche.mockClear();
        normalisePotentialConceptId.mockClear();
    });

    test('renders grouped asserted and missing relation rows using compact cartouches', () => {
        const container = document.createElement('div');
        const debugData = {
            display_elements: {
                schema_version: 'turn_display_elements_v1',
                elements: [
                    {
                        element_id: 'screen_relation_truth_state',
                        element_type: 'relation_truth_state',
                        channel: 'screen',
                        order: 41,
                        intent: 'truth_state_relation_view',
                        payload: {
                            title: 'Current truth state',
                            groups: [
                                {
                                    label: 'Conference-level',
                                    status: 'asserted',
                                    assertions: [
                                        {
                                            assertion_id: 'a1',
                                            arg1: '#V#michael_witbrock',
                                            predicate: '#V#attended_event',
                                            arg2: '#V#international_ai_cooperation_and_governance_forum_2025_melbourne',
                                            is_asserted: true
                                        }
                                    ]
                                },
                                {
                                    label: 'Missing (should exist)',
                                    status: 'missing_expected',
                                    assertions: [
                                        {
                                            assertion_id: 'a2',
                                            arg1: '#V#michael_witbrock',
                                            predicate: '#V#panelist_in_event',
                                            arg2: '#V#panel_4_ai_for_industry_ai_for_society_iaicgf_2025_melbourne',
                                            is_asserted: false
                                        }
                                    ]
                                }
                            ]
                        },
                        provenance: { source: 'test' }
                    }
                ]
            }
        };

        __testOnly_renderDisplayElementsIntoContainer(container, debugData);

        const section = container.querySelector('.chat-display-elements-relation-truth-state-section');
        expect(section).not.toBeNull();

        const rows = container.querySelectorAll('.chat-display-elements-relation-truth-state-assertion');
        expect(rows.length).toBe(2);
        expect(container.querySelectorAll('.chat-display-elements-relation-truth-state-assertion.not-asserted').length).toBe(1);
        expect(container.textContent).toContain('not currently asserted');

        const { createVontologyCartouche } = require('../utils/textDecorator.js');
        expect(createVontologyCartouche).toHaveBeenCalledTimes(6);
    });

    test('derives relation rows from triple-like text when structured elements are absent', () => {
        const container = document.createElement('div');
        container.dataset.originalText = [
            '- #V#michael_witbrock -- #V#panelist_in_event --> #V#panel_4_ai_for_industry_ai_for_society_iaicgf_2025_melbourne',
            'This line is not a triple.'
        ].join('\n');

        __testOnly_renderDisplayElementsIntoContainer(container, {});

        const section = container.querySelector('.chat-display-elements-relation-truth-state-section');
        expect(section).not.toBeNull();
        expect(section.textContent).toContain('Relation triples (parsed from text)');
        expect(section.textContent).toContain('derived from text');

        const rows = container.querySelectorAll('.chat-display-elements-relation-truth-state-assertion');
        expect(rows.length).toBe(1);

        const root = container.querySelector('.chat-display-elements');
        expect(root.dataset.relationTruthStateSource).toBe('derived_from_text');
        expect(root.dataset.relationTripleParseCount).toBe('1');

        const { createVontologyCartouche } = require('../utils/textDecorator.js');
        expect(createVontologyCartouche).toHaveBeenCalledTimes(3);
    });

    test('prefers structured relation elements over text-derived fallback triples', () => {
        const container = document.createElement('div');
        container.dataset.originalText = '#V#a -- #V#p --> #V#b';
        const debugData = {
            display_elements: {
                schema_version: 'turn_display_elements_v1',
                elements: [
                    {
                        element_id: 'screen_relation_truth_state',
                        element_type: 'relation_truth_state',
                        channel: 'screen',
                        order: 41,
                        intent: 'truth_state_relation_view',
                        payload: {
                            title: 'Current truth state',
                            groups: [
                                {
                                    label: 'Structured',
                                    status: 'asserted',
                                    assertions: [
                                        {
                                            assertion_id: 'a1',
                                            arg1: '#V#left',
                                            predicate: '#V#relates_to',
                                            arg2: '#V#right',
                                            is_asserted: true
                                        }
                                    ]
                                }
                            ]
                        }
                    }
                ]
            }
        };

        __testOnly_renderDisplayElementsIntoContainer(container, debugData);

        const section = container.querySelector('.chat-display-elements-relation-truth-state-section');
        expect(section).not.toBeNull();
        expect(section.textContent).toContain('Current truth state');
        expect(section.textContent).not.toContain('derived from text');

        const root = container.querySelector('.chat-display-elements');
        expect(root.dataset.relationTruthStateSource).toBe('structured');
        expect(root.dataset.relationTripleParseCount).toBe('0');

        const { createVontologyCartouche } = require('../utils/textDecorator.js');
        expect(createVontologyCartouche).toHaveBeenCalledTimes(3);
    });
});

describe('kanban display elements', () => {
    test('renders kanban columns/cards with concept and jira links', () => {
        const container = document.createElement('div');
        const debugData = {
            display_elements: {
                schema_version: 'turn_display_elements_v1',
                elements: [
                    {
                        element_id: 'screen_kanban_view',
                        element_type: 'kanban_view',
                        channel: 'screen',
                        order: 33,
                        intent: 'structured_kanban_view',
                        payload: {
                            title: 'Task board',
                            columns: [
                                { column_id: 'pending', label: 'Pending', order: 10 },
                                { column_id: 'done', label: 'Done', order: 20 }
                            ],
                            cards: [
                                {
                                    card_id: '#V#task_alpha',
                                    title: 'Alpha task',
                                    column_id: 'pending',
                                    priority: 'high',
                                    task_links: [
                                        {
                                            link_type: 'von_task',
                                            target_id: '#V#task_alpha',
                                            label: '#V#task_alpha'
                                        },
                                        {
                                            link_type: 'jira_issue',
                                            target_id: 'JVNAUTOSCI-1181',
                                            label: 'JVNAUTOSCI-1181',
                                            href: 'https://naoinstitute.atlassian.net/browse/JVNAUTOSCI-1181'
                                        }
                                    ]
                                }
                            ]
                        },
                        provenance: { source: 'test' }
                    }
                ]
            }
        };

        __testOnly_renderDisplayElementsIntoContainer(container, debugData);

        const section = container.querySelector('.chat-display-elements-kanban-section');
        expect(section).not.toBeNull();
        expect(section.textContent).toContain('Task board');

        const columns = container.querySelectorAll('.chat-display-elements-kanban-column');
        expect(columns.length).toBe(2);
        expect(columns[0].textContent).toContain('Pending');

        const cards = container.querySelectorAll('.chat-display-elements-kanban-card');
        expect(cards.length).toBe(1);
        expect(cards[0].textContent).toContain('Alpha task');

        const conceptButton = cards[0].querySelector('.chat-display-elements-concept-link');
        expect(conceptButton).not.toBeNull();
        expect(conceptButton.dataset.conceptId).toBe('#V#task_alpha');

        const jiraLink = cards[0].querySelector('a[href="https://naoinstitute.atlassian.net/browse/JVNAUTOSCI-1181"]');
        expect(jiraLink).not.toBeNull();
    });
});

describe('calendar display elements', () => {
    test('renders calendar day cards with date labels and task links', () => {
        const container = document.createElement('div');
        const debugData = {
            display_elements: {
                schema_version: 'turn_display_elements_v1',
                elements: [
                    {
                        element_id: 'screen_calendar_view',
                        element_type: 'calendar_view',
                        channel: 'screen',
                        order: 38,
                        intent: 'structured_calendar_view',
                        payload: {
                            title: 'Upcoming schedule',
                            default_granularity: 'month',
                            focus_date: '2026-02-17',
                            items: [
                                {
                                    item_id: '#V#task_alpha',
                                    title: 'Alpha task',
                                    start_at: '2026-02-17',
                                    all_day: true,
                                    status: 'pending',
                                    task_links: [
                                        {
                                            link_type: 'von_task',
                                            target_id: '#V#task_alpha',
                                            label: '#V#task_alpha'
                                        },
                                        {
                                            link_type: 'jira_issue',
                                            target_id: 'JVNAUTOSCI-1177',
                                            label: 'JVNAUTOSCI-1177',
                                            href: 'https://naoinstitute.atlassian.net/browse/JVNAUTOSCI-1177'
                                        }
                                    ]
                                }
                            ]
                        },
                        provenance: { source: 'test' }
                    }
                ]
            }
        };

        __testOnly_renderDisplayElementsIntoContainer(container, debugData);

        const section = container.querySelector('.chat-display-elements-calendar-section');
        expect(section).not.toBeNull();
        expect(section.textContent).toContain('Upcoming schedule');
        expect(section.textContent).toContain('Alpha task');

        const dayCards = container.querySelectorAll('.chat-display-elements-calendar-day');
        expect(dayCards.length).toBe(1);
        expect(dayCards[0].textContent).toContain('2026');

        const conceptButton = section.querySelector('.chat-display-elements-concept-link');
        expect(conceptButton).not.toBeNull();
        expect(conceptButton.dataset.conceptId).toBe('#V#task_alpha');

        const jiraLink = section.querySelector('a[href="https://naoinstitute.atlassian.net/browse/JVNAUTOSCI-1177"]');
        expect(jiraLink).not.toBeNull();
    });
});

describe('chart display elements', () => {
    test('renders structured chart view with svg and readable legend', () => {
        const container = document.createElement('div');
        const debugData = {
            display_elements: {
                schema_version: 'turn_display_elements_v1',
                elements: [
                    {
                        element_id: 'screen_chart_view',
                        element_type: 'chart_view',
                        channel: 'screen',
                        order: 37,
                        intent: 'structured_chart_view',
                        payload: {
                            title: 'Task trend',
                            chart_type: 'line',
                            x_axis: 'Week',
                            y_axis: 'Count',
                            legend: true,
                            series: [
                                {
                                    series_id: 'open_tasks',
                                    label: 'Open tasks',
                                    points: [
                                        { x: '2026-02-17', y: 8 },
                                        { x: '2026-02-24', y: 6 }
                                    ]
                                },
                                {
                                    series_id: 'closed_tasks',
                                    label: 'Closed tasks',
                                    points: [
                                        { x: '2026-02-17', y: 2 },
                                        { x: '2026-02-24', y: 4 }
                                    ]
                                }
                            ]
                        },
                        provenance: { source: 'test' }
                    }
                ]
            }
        };

        __testOnly_renderDisplayElementsIntoContainer(container, debugData);

        const section = container.querySelector('.chat-display-elements-chart-section');
        expect(section).not.toBeNull();
        expect(section.textContent).toContain('Task trend');
        expect(section.textContent).toContain('Open tasks');
        expect(section.textContent).toContain('Closed tasks');

        const svg = section.querySelector('.chat-display-elements-chart-svg');
        expect(svg).not.toBeNull();
        expect(svg.getAttribute('viewBox')).toContain('0 0');

        const legendItems = section.querySelectorAll('.chat-display-elements-chart-legend-item');
        expect(legendItems.length).toBe(2);

        const fallbackRows = section.querySelectorAll('.chat-display-elements-chart-fallback-list li');
        expect(fallbackRows.length).toBe(2);
    });
});

describe('location display elements', () => {
    test('renders location map markers with address fallback and task links', () => {
        const container = document.createElement('div');
        const debugData = {
            display_elements: {
                schema_version: 'turn_display_elements_v1',
                elements: [
                    {
                        element_id: 'screen_location_view',
                        element_type: 'location_view',
                        channel: 'screen',
                        order: 39,
                        intent: 'structured_location_view',
                        payload: {
                            title: 'Meeting locations',
                            points: [
                                {
                                    point_id: '#V#task_alpha',
                                    label: 'AUT city campus',
                                    latitude: -36.8509,
                                    longitude: 174.7676,
                                    address: '55 Wellesley Street East, Auckland',
                                    task_links: [
                                        {
                                            link_type: 'von_task',
                                            target_id: '#V#task_alpha',
                                            label: '#V#task_alpha'
                                        }
                                    ]
                                },
                                {
                                    point_id: '#V#task_beta',
                                    label: 'Remote participant',
                                    address: 'Wellington, New Zealand'
                                }
                            ]
                        },
                        provenance: { source: 'test' }
                    }
                ]
            }
        };

        __testOnly_renderDisplayElementsIntoContainer(container, debugData);

        const section = container.querySelector('.chat-display-elements-location-section');
        expect(section).not.toBeNull();
        expect(section.textContent).toContain('Meeting locations');
        expect(section.textContent).toContain('AUT city campus');
        expect(section.textContent).toContain('Wellington, New Zealand');

        const markers = container.querySelectorAll('.chat-display-elements-location-map-marker');
        expect(markers.length).toBe(1);

        const mapLinks = section.querySelectorAll('.chat-display-elements-location-map-link');
        expect(mapLinks.length).toBeGreaterThanOrEqual(1);
        expect(mapLinks[0].href).toContain('openstreetmap.org');

        const conceptButton = section.querySelector('.chat-display-elements-concept-link');
        expect(conceptButton).not.toBeNull();
        expect(conceptButton.dataset.conceptId).toBe('#V#task_alpha');
    });
});

describe('document display elements', () => {
    test('renders collapsible document cards with section excerpts and citations', () => {
        const container = document.createElement('div');
        const debugData = {
            display_elements: {
                schema_version: 'turn_display_elements_v1',
                elements: [
                    {
                        element_id: 'screen_document_view',
                        element_type: 'document_view',
                        channel: 'screen',
                        order: 40,
                        intent: 'structured_document_view',
                        payload: {
                            title: 'Knowledge snippets',
                            documents: [
                                {
                                    document_id: 'doc_alpha',
                                    title: 'Alpha document',
                                    source_uri: 'https://example.com/doc-alpha',
                                    source_label: 'search_knowledge_base',
                                    updated_at: '2026-02-17T10:00:00Z',
                                    sections: [
                                        {
                                            section_id: 's1',
                                            heading: 'Summary',
                                            excerpt: 'Alpha excerpt ... [truncated]',
                                            excerpt_truncated: true,
                                            excerpt_original_char_count: 1200,
                                            citation: 'https://example.com/doc-alpha#summary',
                                            task_links: [
                                                {
                                                    link_type: 'von_task',
                                                    target_id: '#V#task_alpha',
                                                    label: '#V#task_alpha'
                                                }
                                            ]
                                        }
                                    ]
                                }
                            ]
                        },
                        provenance: { source: 'test' }
                    }
                ]
            }
        };

        __testOnly_renderDisplayElementsIntoContainer(container, debugData);

        const section = container.querySelector('.chat-display-elements-document-section');
        expect(section).not.toBeNull();
        expect(section.textContent).toContain('Knowledge snippets');
        expect(section.textContent).toContain('Alpha document');
        expect(section.textContent).toContain('Excerpt truncated');

        const details = section.querySelectorAll('.chat-display-elements-document-card');
        expect(details.length).toBe(1);
        expect(details[0].open).toBe(true);

        const citationLink = section.querySelector('a[href="https://example.com/doc-alpha#summary"]');
        expect(citationLink).not.toBeNull();

        const conceptButton = section.querySelector('.chat-display-elements-concept-link');
        expect(conceptButton).not.toBeNull();
        expect(conceptButton.dataset.conceptId).toBe('#V#task_alpha');
    });
});

describe('relation graph display elements', () => {
    beforeEach(() => {
        const { createVontologyCartouche } = require('../utils/textDecorator.js');
        createVontologyCartouche.mockClear();
    });

    test('renders relation graph nodes with clickable cartouches and predicate edge labels', () => {
        const container = document.createElement('div');
        const debugData = {
            display_elements: {
                schema_version: 'turn_display_elements_v1',
                elements: [
                    {
                        element_id: 'screen_relation_graph_view',
                        element_type: 'relation_graph_view',
                        channel: 'screen',
                        order: 43,
                        intent: 'relation_graph_view',
                        payload: {
                            title: 'Predicate relation graph',
                            nodes: [
                                {
                                    node_id: '#V#michael_witbrock',
                                    label: 'Michael Witbrock',
                                    node_kind: 'individual'
                                },
                                {
                                    node_id: '#V#panel_4_ai_for_industry_ai_for_society_iaicgf_2025_melbourne',
                                    label: 'Panel 4',
                                    node_kind: 'individual'
                                }
                            ],
                            edges: [
                                {
                                    edge_id: 'edge_1',
                                    source: '#V#michael_witbrock',
                                    target: '#V#panel_4_ai_for_industry_ai_for_society_iaicgf_2025_melbourne',
                                    predicate: '#V#panelist_in_event',
                                    direction: 'directed'
                                }
                            ],
                            focus_node_id: '#V#michael_witbrock'
                        },
                        provenance: { source: 'test' }
                    }
                ]
            }
        };

        __testOnly_renderDisplayElementsIntoContainer(container, debugData);

        const section = container.querySelector('.chat-display-elements-relation-graph-section');
        expect(section).not.toBeNull();
        expect(section.textContent).toContain('Predicate relation graph');

        const nodes = container.querySelectorAll('.chat-display-elements-relation-graph-node');
        expect(nodes.length).toBe(2);
        expect(container.querySelectorAll('.chat-display-elements-relation-graph-edge-label').length).toBe(1);
        expect(container.textContent).toContain('#V#panelist_in_event');

        const { createVontologyCartouche } = require('../utils/textDecorator.js');
        expect(createVontologyCartouche).toHaveBeenCalledTimes(2);
    });
});

describe('hierarchy display elements', () => {
    beforeEach(() => {
        const { createVontologyCartouche } = require('../utils/textDecorator.js');
        createVontologyCartouche.mockClear();
    });

    test('renders hierarchy with focus neighbourhood panels for parents, siblings and children', () => {
        const container = document.createElement('div');
        const debugData = {
            display_elements: {
                schema_version: 'turn_display_elements_v1',
                elements: [
                    {
                        element_id: 'screen_hierarchy_view',
                        element_type: 'hierarchy_view',
                        channel: 'screen',
                        order: 42,
                        intent: 'hierarchy_view',
                        payload: {
                            title: 'Meeting hierarchy',
                            nodes: [
                                { node_id: '#V#meeting', label: 'Meeting', node_kind: 'type' },
                                { node_id: '#V#reading_group_meeting', label: 'Reading group meeting', node_kind: 'type' },
                                { node_id: '#V#naoi_reading_group_meeting', label: 'NAOI reading group meeting', node_kind: 'type' },
                                { node_id: '#V#sail_reading_group_meeting', label: 'SAIL reading group meeting', node_kind: 'type' },
                                { node_id: '#V#other_reading_group_meeting', label: 'Other reading group meeting', node_kind: 'type' }
                            ],
                            edges: [
                                {
                                    edge_id: 'hierarchy_edge_1',
                                    parent_node_id: '#V#meeting',
                                    child_node_id: '#V#reading_group_meeting',
                                    predicate: '#V#is_a_type_of',
                                    branch_kind: 'type_hierarchy'
                                },
                                {
                                    edge_id: 'hierarchy_edge_2',
                                    parent_node_id: '#V#reading_group_meeting',
                                    child_node_id: '#V#naoi_reading_group_meeting',
                                    predicate: '#V#is_a_type_of',
                                    branch_kind: 'type_hierarchy'
                                },
                                {
                                    edge_id: 'hierarchy_edge_3',
                                    parent_node_id: '#V#reading_group_meeting',
                                    child_node_id: '#V#other_reading_group_meeting',
                                    predicate: '#V#is_a_type_of',
                                    branch_kind: 'type_hierarchy'
                                },
                                {
                                    edge_id: 'hierarchy_edge_4',
                                    parent_node_id: '#V#naoi_reading_group_meeting',
                                    child_node_id: '#V#sail_reading_group_meeting',
                                    predicate: '#V#is_a_type_of',
                                    branch_kind: 'type_hierarchy'
                                }
                            ],
                            focus_node_id: '#V#naoi_reading_group_meeting',
                            root_node_ids: ['#V#meeting'],
                            expansion: {
                                show_parents: true,
                                show_children: true,
                                show_siblings: true,
                                max_depth: 4
                            }
                        },
                        provenance: { source: 'test' }
                    }
                ]
            }
        };

        __testOnly_renderDisplayElementsIntoContainer(container, debugData);

        const section = container.querySelector('.chat-display-elements-hierarchy-section');
        expect(section).not.toBeNull();
        expect(section.textContent).toContain('Meeting hierarchy');
        expect(section.textContent).toContain('Parents (1)');
        expect(section.textContent).toContain('Siblings (1)');
        expect(section.textContent).toContain('Children (1)');
        expect(section.textContent).toContain('Hierarchy tree');

        const { createVontologyCartouche } = require('../utils/textDecorator.js');
        expect(createVontologyCartouche).toHaveBeenCalled();
    });
});

describe('chat insert prompt button behaviour', () => {
    beforeEach(() => {
        document.body.innerHTML = `
            <button id="sendButton"></button>
            <textarea id="promptInput"></textarea>
        `;
    });

    test('click inserts and submits by default', () => {
        const sendButton = document.getElementById('sendButton');
        const promptInput = document.getElementById('promptInput');

        sendButton.click = jest.fn();

        const root = document.createElement('div');
        root.innerHTML = '<blockquote><p><strong>"Do the thing"</strong></p></blockquote>';
        __testOnly_convertQuotedInstructionBlockquotesToButtons(root);

        const btn = root.querySelector('.chat-insert-prompt-button');
        expect(btn).not.toBeNull();

        btn.dispatchEvent(new MouseEvent('click', { bubbles: true }));

        expect(String(promptInput.value)).toContain('Do the thing');
        expect(sendButton.click).toHaveBeenCalledTimes(1);
    });

    test('shift-click inserts without submitting', () => {
        const sendButton = document.getElementById('sendButton');
        const promptInput = document.getElementById('promptInput');

        sendButton.click = jest.fn();

        const root = document.createElement('div');
        root.innerHTML = '<blockquote><p><strong>"Do the thing"</strong></p></blockquote>';
        __testOnly_convertQuotedInstructionBlockquotesToButtons(root);

        const btn = root.querySelector('.chat-insert-prompt-button');
        expect(btn).not.toBeNull();

        btn.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }));

        expect(String(promptInput.value)).toContain('Do the thing');
        expect(sendButton.click).toHaveBeenCalledTimes(0);
    });

    test('supports blockquotes with plain quoted text (no strong)', () => {
        const sendButton = document.getElementById('sendButton');
        const promptInput = document.getElementById('promptInput');

        sendButton.click = jest.fn();

        const root = document.createElement('div');
        root.innerHTML = '<blockquote><p>“Create the full representation as specified.”</p></blockquote>';
        __testOnly_convertQuotedInstructionBlockquotesToButtons(root);

        const btn = root.querySelector('.chat-insert-prompt-button');
        expect(btn).not.toBeNull();
        expect(btn.textContent).toBe('Create the full representation as specified.');

        btn.dispatchEvent(new MouseEvent('click', { bubbles: true }));

        expect(String(promptInput.value)).toContain('Create the full representation as specified.');
        expect(sendButton.click).toHaveBeenCalledTimes(1);
    });

    test('supports unquoted strong blockquote confirmation prompt', () => {
        const sendButton = document.getElementById('sendButton');
        const promptInput = document.getElementById('promptInput');

        sendButton.click = jest.fn();

        const root = document.createElement('div');
        root.innerHTML =
            '<blockquote><p><strong>Proceed with creation using verified parents and contribution‑based modelling?</strong></p></blockquote>';
        __testOnly_convertQuotedInstructionBlockquotesToButtons(root);

        const btn = root.querySelector('.chat-insert-prompt-button');
        expect(btn).not.toBeNull();
        expect(btn.textContent).toBe('Proceed with creation using verified parents and contribution‑based modelling?');

        btn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        expect(String(promptInput.value)).toContain('Proceed with creation using verified parents and contribution‑based modelling?');
        expect(sendButton.click).toHaveBeenCalledTimes(1);
    });
});

describe('chat inline insert prompt button behaviour', () => {
    beforeEach(() => {
        document.body.innerHTML = `
            <button id="sendButton"></button>
            <textarea id="promptInput"></textarea>
        `;
    });

    test('inline quoted strong (e.g. “Yes”) becomes an insert button', () => {
        const sendButton = document.getElementById('sendButton');
        const promptInput = document.getElementById('promptInput');

        sendButton.click = jest.fn();

        const root = document.createElement('div');
        root.innerHTML = '<p>If you say <strong>“Yes”</strong>, I will do the thing.</p>';
        __testOnly_convertInlineQuotedStrongSegmentsToButtons(root);

        const btn = root.querySelector('.chat-insert-prompt-button');
        expect(btn).not.toBeNull();
        expect(btn.textContent).toBe('Yes');

        btn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        expect(String(promptInput.value)).toContain('Yes');
        expect(sendButton.click).toHaveBeenCalledTimes(1);
    });
});

describe('chat list-item insert prompt button behaviour', () => {
    beforeEach(() => {
        document.body.innerHTML = `
            <button id="sendButton"></button>
            <textarea id="promptInput"></textarea>
        `;
    });

    test('quoted bold list item becomes an insert button', () => {
        const sendButton = document.getElementById('sendButton');
        const promptInput = document.getElementById('promptInput');
        sendButton.click = jest.fn();

        const root = document.createElement('div');
        root.innerHTML = `
            <ul>
                <li><strong>“Extract and materialise the full author list as researcher concepts.”</strong></li>
            </ul>
        `;

        __testOnly_convertQuotedInstructionListItemsToButtons(root);

        const btn = root.querySelector('.chat-insert-prompt-button');
        expect(btn).not.toBeNull();
        expect(btn.textContent).toBe('Extract and materialise the full author list as researcher concepts.');

        btn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        expect(String(promptInput.value)).toContain('Extract and materialise the full author list as researcher concepts.');
        expect(sendButton.click).toHaveBeenCalledTimes(1);
    });
});

describe('chat reply options button behaviour', () => {
    beforeEach(() => {
        document.body.innerHTML = `
            <button id="sendButton"></button>
            <textarea id="promptInput"></textarea>
        `;
    });

    test('list options become buttons that insert and submit by default', () => {
        const sendButton = document.getElementById('sendButton');
        const promptInput = document.getElementById('promptInput');
        sendButton.click = jest.fn();

        const root = document.createElement('div');
        root.innerHTML = `
            <p>Please reply with one of:</p>
            <ul>
                <li><strong>“Yes, scan all emails from the last 24 hours and update the to-do list.”</strong></li>
                <li><strong>“Scan them, but show me the tasks before adding.”</strong></li>
            </ul>
        `;

        __testOnly_convertReplyOptionsListsToButtons(root);

        const list = root.querySelector('ul');
        expect(list).not.toBeNull();

        const items = Array.from(list.querySelectorAll(':scope > li'));
        expect(items.length).toBe(2);

        const buttons = Array.from(root.querySelectorAll('.chat-insert-prompt-button'));
        expect(buttons.length).toBe(2);

        buttons[0].dispatchEvent(new MouseEvent('click', { bubbles: true }));

        expect(String(promptInput.value)).toContain('Yes, scan all emails from the last 24 hours and update the to-do list.');
        expect(sendButton.click).toHaveBeenCalledTimes(1);
    });

    test('shift-click inserts without submitting', () => {
        const sendButton = document.getElementById('sendButton');
        const promptInput = document.getElementById('promptInput');
        sendButton.click = jest.fn();

        const root = document.createElement('div');
        root.innerHTML = `
            <p>Please reply with one of:</p>
            <ul>
                <li>"Scan them, but show me the tasks before adding."</li>
            </ul>
        `;

        __testOnly_convertReplyOptionsListsToButtons(root);

        const list = root.querySelector('ul');
        expect(list).not.toBeNull();
        expect(list.querySelectorAll(':scope > li').length).toBe(1);

        const btn = root.querySelector('.chat-insert-prompt-button');
        expect(btn).not.toBeNull();

        btn.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }));

        expect(String(promptInput.value)).toContain('Scan them, but show me the tasks before adding.');
        expect(sendButton.click).toHaveBeenCalledTimes(0);
    });

    test('supports "tell me how you want to proceed" marker and splits multi-option items', () => {
        const sendButton = document.getElementById('sendButton');
        const promptInput = document.getElementById('promptInput');
        sendButton.click = jest.fn();

        const root = document.createElement('div');
        root.innerHTML = `
            <p>Tell me how you want to proceed:</p>
            <ul>
                <li><strong>“Add both new tasks to today’s to-do list.”</strong></li>
                <li><strong>“Add only #2.” / “Add only #3.”</strong></li>
                <li><strong>“Add them as future / backlog items.”</strong></li>
            </ul>
        `;

        __testOnly_convertReplyOptionsListsToButtons(root);

        const list = root.querySelector('ul');
        expect(list).not.toBeNull();
        expect(list.querySelectorAll(':scope > li').length).toBe(4);

        const buttons = Array.from(root.querySelectorAll('.chat-insert-prompt-button'));
        expect(buttons.map((b) => b.textContent)).toEqual([
            "Add both new tasks to today’s to-do list.",
            'Add only #2.',
            'Add only #3.',
            'Add them as future / backlog items.'
        ]);

        buttons[2].dispatchEvent(new MouseEvent('click', { bubbles: true }));
        expect(String(promptInput.value)).toContain('Add only #3.');
        expect(sendButton.click).toHaveBeenCalledTimes(1);
    });
});

describe('LLM debug warnings (presenter channel health)', () => {
    test('flags missing spoken channel when screen exists', () => {
        const warnings = __testOnly_deriveLlmDebugWarnings({
            presenter_channels: {
                screen: 'On-screen content',
                spoken: null,
                format: 'tagged_blocks_v1'
            }
        });

        expect(warnings).toContain(
            'Presenter output missing spoken channel; text-to-speech will fall back to screen text.'
        );
    });

    test('flags missing screen channel when spoken exists', () => {
        const warnings = __testOnly_deriveLlmDebugWarnings({
            presenter_channels: {
                screen: null,
                spoken: 'Talk track',
                format: 'tagged_blocks_v1'
            }
        });

        expect(warnings).toContain(
            'Presenter output missing screen channel; display will fall back to spoken text.'
        );
    });

    test('uses display elements contract when presenter channels are missing', () => {
        const warnings = __testOnly_deriveLlmDebugWarnings({
            display_elements: {
                schema_version: 'turn_display_elements_v1',
                elements: [
                    {
                        element_id: 'screen_text',
                        element_type: 'text_block',
                        channel: 'screen',
                        intent: 'primary_response',
                        payload: { text: 'On-screen content' }
                    },
                    {
                        element_id: 'spoken_text',
                        element_type: 'text_block',
                        channel: 'spoken',
                        intent: 'narration',
                        payload: { text: 'Talk track' }
                    }
                ]
            }
        });

        expect(warnings).not.toContain(
            'Presenter output missing spoken channel; text-to-speech will fall back to screen text.'
        );
        expect(warnings).not.toContain(
            'Presenter output missing screen channel; display will fall back to spoken text.'
        );
    });

    test('flags failed spoken backfill attempt', () => {
        const warnings = __testOnly_deriveLlmDebugWarnings({
            presenter_channels: {
                screen: 'On-screen content',
                spoken: '',
                format: 'narration_fallback_v1'
            },
            spoken_backfill_second_pass_attempted: true,
            spoken_backfill_second_pass_reason: 'missing_spoken'
        });

        expect(warnings).toContain(
            'Spoken backfill attempted but spoken channel is still missing (missing_spoken).'
        );
    });

    test('flags when response claims more operations than executed tools', () => {
        const warnings = __testOnly_deriveLlmDebugWarnings({
            response: 'Done — 9 links added.',
            tool_invocations: [
                { method: 'add_relationship', arguments: { i: 0 } },
                { method: 'add_relationship', arguments: { i: 1 } },
                { method: 'add_relationship', arguments: { i: 2 } },
                { method: 'add_relationship', arguments: { i: 3 } }
            ]
        });

        expect(warnings).toContain(
            'Response claims 9 operations, but only 4 tool invocations were recorded.'
        );
    });

    test('surfaces tool-call parse errors from tool invocations', () => {
        const warnings = __testOnly_deriveLlmDebugWarnings({
            response: 'Tool call was not executed due to an MCP serialisation error.',
            tool_invocations: [
                {
                    method: '__tool_call_parse_error__',
                    error: 'Tool call was not executed: multiple JSON values were emitted in one response.'
                }
            ]
        });

        expect(warnings).toContain(
            'Tool call was not executed: multiple JSON values were emitted in one response.'
        );
    });

    test('flags when max tool invocation cap is hit but response still looks tool-shaped', () => {
        const warnings = __testOnly_deriveLlmDebugWarnings({
            response: '{"action":"call_tool","tool":"test","payload":{}}',
            tool_invocations: [{ method: 'a' }, { method: 'b' }],
            internal_mcp: {
                execution_caps: {
                    max_tool_invocations: 2,
                    tool_batch_cap: 1
                }
            }
        });

        expect(warnings).toContain(
            'Configured tool-invocation cap (2) was reached; later tool-shaped output was not executed.'
        );
    });
});

describe('LLM debug popup metadata (internal MCP caps + usage)', () => {
    test('includes internal MCP caps and usage against them', () => {
        const metadata = __testOnly_buildLlmDebugMetadata({
            model: 'gpt-test',
            messages: [],
            tool_invocations: [{}, {}, {}],
            internal_mcp: {
                execution_caps: {
                    max_tool_invocations: 5,
                    tool_batch_cap: 2
                },
                tool_use_progress: {
                    enabled: true,
                    request_id: 'req-123'
                }
            }
        });

        expect(metadata.internal_mcp).toBeTruthy();
        expect(metadata.internal_mcp.execution_caps).toEqual({
            max_tool_invocations: 5,
            tool_batch_cap: 2
        });

        expect(metadata.internal_mcp.usage_against_caps).toEqual({
            tool_invocations_done: 3,
            tool_invocations_cap: 5,
            tool_invocations_remaining: 2,
            tool_invocations_exceeded: false,
            tool_batch_cap: 2,
            estimated_batches: 2,
            estimated_last_batch_size: 1
        });

        expect(metadata.internal_mcp.tool_use_progress).toEqual({
            enabled: true,
            request_id: 'req-123'
        });
    });

    test('includes render plan provenance summary when present', () => {
        const metadata = __testOnly_buildLlmDebugMetadata({
            model: 'gpt-test',
            messages: [],
            render_plan: {
                enabled: true,
                attempted: true,
                success: true,
                reason: 'resolved',
                render_mode: 'spoken+screen',
                should_narrate: true,
                selection_rationale: 'Selected table and workflow views for task-focused output.',
                request_payload_object_kind: 'concept',
                request_payload_selected_concept_id: '#V#task_123',
                selected_renderer_ids: ['#V#renderer_a', '#V#renderer_b'],
                selected_renderer_types: ['table', 'workflow'],
                selected_modalities: ['screen', 'narrated_audio'],
                screen_element_mapping_mode: 'selected_renderer_types',
                screen_element_reason_codes: ['renderer_screen_elements:selected_renderer_types'],
                screen_element_families: ['table', 'workflow'],
                screen_table_record_sets: [
                    {
                        element_id: 'screen_task_table',
                        provenance: {
                            source_tool: 'task_list',
                            record_family: 'tasks'
                        }
                    }
                ],
                screen_workflow_elements: [
                    {
                        element_id: 'screen_workflow_view',
                        provenance: {
                            source_tools: ['workflow_list_instances', 'workflow_get_instance'],
                            record_family: 'workflow_instances'
                        }
                    }
                ]
            }
        });

        expect(metadata.render_plan).toMatchObject({
            enabled: true,
            attempted: true,
            success: true,
            reason: 'resolved',
            selection_rationale: 'Selected table and workflow views for task-focused output.',
            render_mode: 'spoken+screen',
            should_narrate: true,
            request_payload_object_kind: 'concept',
            request_payload_selected_concept_id: '#V#task_123',
            selected_renderer_count: 2,
            selected_renderer_ids: ['#V#renderer_a', '#V#renderer_b'],
            selected_renderer_types: ['table', 'workflow'],
            selected_modalities: ['screen', 'narrated_audio'],
            screen_element_mapping_mode: 'selected_renderer_types',
            screen_element_reason_codes: ['renderer_screen_elements:selected_renderer_types'],
            screen_element_families: ['table', 'workflow'],
            source_tools: ['task_list', 'workflow_list_instances', 'workflow_get_instance'],
            record_families: ['tasks', 'workflow_instances'],
            screen_table_record_set_count: 1,
            screen_workflow_element_count: 1
        });
    });

    test('includes kanban render plan provenance counts when present', () => {
        const metadata = __testOnly_buildLlmDebugMetadata({
            model: 'gpt-test',
            messages: [],
            render_plan: {
                enabled: true,
                attempted: true,
                success: true,
                reason: 'resolved',
                selected_renderer_ids: ['#V#renderer_kanban'],
                selected_renderer_types: ['kanban'],
                screen_element_families: ['kanban_view'],
                screen_kanban_elements: [
                    {
                        element_id: 'screen_kanban_view',
                        provenance: {
                            source_tools: ['task_list', 'workflow_list_instances'],
                            record_family: 'tasks_and_workflows'
                        }
                    }
                ]
            }
        });

        expect(metadata.render_plan).toMatchObject({
            selected_renderer_types: ['kanban'],
            screen_element_families: ['kanban_view'],
            screen_kanban_element_count: 1,
            source_tools: ['task_list', 'workflow_list_instances'],
            record_families: ['tasks_and_workflows']
        });
    });

    test('includes calendar render plan provenance counts when present', () => {
        const metadata = __testOnly_buildLlmDebugMetadata({
            model: 'gpt-test',
            messages: [],
            render_plan: {
                enabled: true,
                attempted: true,
                success: true,
                reason: 'resolved',
                selected_renderer_ids: ['#V#renderer_calendar'],
                selected_renderer_types: ['calendar'],
                screen_element_families: ['calendar_view'],
                screen_calendar_elements: [
                    {
                        element_id: 'screen_calendar_view',
                        provenance: {
                            source_tools: ['task_list', 'workflow_list_instances'],
                            record_family: 'calendar_items'
                        }
                    }
                ]
            }
        });

        expect(metadata.render_plan).toMatchObject({
            selected_renderer_types: ['calendar'],
            screen_element_families: ['calendar_view'],
            screen_calendar_element_count: 1,
            source_tools: ['task_list', 'workflow_list_instances'],
            record_families: ['calendar_items']
        });
    });

    test('includes location render plan provenance counts when present', () => {
        const metadata = __testOnly_buildLlmDebugMetadata({
            model: 'gpt-test',
            messages: [],
            render_plan: {
                enabled: true,
                attempted: true,
                success: true,
                reason: 'resolved',
                selected_renderer_ids: ['#V#renderer_location'],
                selected_renderer_types: ['location'],
                screen_element_families: ['location_view'],
                screen_location_elements: [
                    {
                        element_id: 'screen_location_view',
                        provenance: {
                            source_tools: ['task_list'],
                            record_family: 'location_points'
                        }
                    }
                ]
            }
        });

        expect(metadata.render_plan).toMatchObject({
            selected_renderer_types: ['location'],
            screen_element_families: ['location_view'],
            screen_location_element_count: 1,
            source_tools: ['task_list'],
            record_families: ['location_points']
        });
    });

    test('includes chart render plan provenance counts when present', () => {
        const metadata = __testOnly_buildLlmDebugMetadata({
            model: 'gpt-test',
            messages: [],
            render_plan: {
                enabled: true,
                attempted: true,
                success: true,
                reason: 'resolved',
                selected_renderer_ids: ['#V#renderer_chart'],
                selected_renderer_types: ['chart'],
                screen_element_families: ['chart_view'],
                screen_chart_elements: [
                    {
                        element_id: 'screen_chart_view',
                        provenance: {
                            source_tools: ['task_list'],
                            record_family: 'chart_series'
                        }
                    }
                ]
            }
        });

        expect(metadata.render_plan).toMatchObject({
            selected_renderer_types: ['chart'],
            screen_element_families: ['chart_view'],
            screen_chart_element_count: 1,
            source_tools: ['task_list'],
            record_families: ['chart_series']
        });
    });

    test('includes document render plan provenance counts when present', () => {
        const metadata = __testOnly_buildLlmDebugMetadata({
            model: 'gpt-test',
            messages: [],
            render_plan: {
                enabled: true,
                attempted: true,
                success: true,
                reason: 'resolved',
                selected_renderer_ids: ['#V#renderer_document'],
                selected_renderer_types: ['document'],
                screen_element_families: ['document_view'],
                screen_document_elements: [
                    {
                        element_id: 'screen_document_view',
                        provenance: {
                            source_tools: ['search_knowledge_base'],
                            record_family: 'documents'
                        }
                    }
                ]
            }
        });

        expect(metadata.render_plan).toMatchObject({
            selected_renderer_types: ['document'],
            screen_element_families: ['document_view'],
            screen_document_element_count: 1,
            source_tools: ['search_knowledge_base'],
            record_families: ['documents']
        });
    });

    test('includes relation graph render plan provenance counts when present', () => {
        const metadata = __testOnly_buildLlmDebugMetadata({
            model: 'gpt-test',
            messages: [],
            render_plan: {
                enabled: true,
                attempted: true,
                success: true,
                reason: 'resolved',
                selected_renderer_ids: ['#V#renderer_relation_graph'],
                selected_renderer_types: ['relation_graph'],
                screen_element_families: ['relation_graph_view'],
                screen_relation_graph_elements: [
                    {
                        element_id: 'screen_relation_graph_view',
                        provenance: {
                            source_tools: ['get_predicate_extent'],
                            record_family: 'relation_graph'
                        }
                    }
                ]
            }
        });

        expect(metadata.render_plan).toMatchObject({
            selected_renderer_types: ['relation_graph'],
            screen_element_families: ['relation_graph_view'],
            screen_relation_graph_element_count: 1,
            source_tools: ['get_predicate_extent'],
            record_families: ['relation_graph']
        });
    });

    test('includes hierarchy render plan provenance counts when present', () => {
        const metadata = __testOnly_buildLlmDebugMetadata({
            model: 'gpt-test',
            messages: [],
            render_plan: {
                enabled: true,
                attempted: true,
                success: true,
                reason: 'resolved',
                selected_renderer_ids: ['#V#renderer_hierarchy'],
                selected_renderer_types: ['hierarchy'],
                screen_element_families: ['hierarchy_view'],
                screen_hierarchy_elements: [
                    {
                        element_id: 'screen_hierarchy_view',
                        provenance: {
                            source_tools: ['fetch_concept'],
                            record_family: 'hierarchy'
                        }
                    }
                ]
            }
        });

        expect(metadata.render_plan).toMatchObject({
            selected_renderer_types: ['hierarchy'],
            screen_element_families: ['hierarchy_view'],
            screen_hierarchy_element_count: 1,
            source_tools: ['fetch_concept'],
            record_families: ['hierarchy']
        });
    });

    test('falls back to legacy selected_renderer_definition_ids for historical payloads', () => {
        const metadata = __testOnly_buildLlmDebugMetadata({
            model: 'gpt-test',
            messages: [],
            render_plan: {
                enabled: true,
                reason: 'resolved',
                selected_renderer_definition_ids: ['#V#legacy_renderer']
            }
        });

        expect(metadata.render_plan.selected_renderer_ids).toEqual(['#V#legacy_renderer']);
        expect(metadata.render_plan.selected_renderer_count).toBe(1);
    });

    test('surfaces fallback diagnostics when resolver fails', () => {
        const metadata = __testOnly_buildLlmDebugMetadata({
            model: 'gpt-test',
            messages: [],
            render_plan: {
                enabled: true,
                attempted: true,
                success: false,
                reason: 'resolver_unsuccessful',
                resolver_error_code: 'no_renderer_match',
                resolver_suggestions: ['Add a renderer for transient microtheory objects.']
            }
        });

        expect(metadata.render_plan).toMatchObject({
            attempted: true,
            success: false,
            reason: 'resolver_unsuccessful',
            resolver_error_code: 'no_renderer_match',
            resolver_suggestions: ['Add a renderer for transient microtheory objects.']
        });
    });

    test('summarises turn diagnostics events for non-LLM failures', () => {
        const metadata = __testOnly_buildLlmDebugMetadata({
            model: 'diagnostic',
            messages: [],
            turn_diagnostics: {
                events: [
                    { type: 'file_upload_failure', detail: 'background upload task failed' }
                ]
            }
        });

        expect(metadata.turn_diagnostics).toEqual({
            event_count: 1,
            categories: ['file_upload_failure'],
            latest_event_type: 'file_upload_failure'
        });
    });
});

describe('latest unread jump affordance', () => {
    beforeEach(() => {
        document.body.innerHTML = `
            <div id="chatTab">
                <div class="content-wrapper">
                    <div id="scrollableField"></div>
                </div>
            </div>
        `;
        __testOnly_clearLatestUnreadJumpState();
    });

    test('stays hidden when no unread boundary exists', () => {
        __testOnly_showNewSharedMessagesIndicator();
        const indicator = document.getElementById('newSharedMessagesIndicator');
        expect(indicator).toBeTruthy();
        expect(indicator.style.display).toBe('none');
        expect(indicator.disabled).toBe(true);
    });

    test('jumps to the latest unread boundary when clicked', () => {
        const scrollableField = document.getElementById('scrollableField');
        const message = document.createElement('div');
        message.className = 'chat-message assistant-message';
        scrollableField.appendChild(message);

        const boundary = __testOnly_setLatestUnreadBoundary(message);
        boundary.scrollIntoView = jest.fn();
        boundary.focus = jest.fn();

        __testOnly_showNewSharedMessagesIndicator();
        const indicator = document.getElementById('newSharedMessagesIndicator');
        expect(indicator.style.display).toBe('block');
        expect(indicator.disabled).toBe(false);

        indicator.click();

        expect(__testOnly_jumpToLatestUnreadBoundary()).toBe(true);
        expect(boundary.scrollIntoView).toHaveBeenCalled();
        expect(boundary.focus).toHaveBeenCalled();
    });
});

describe('scroll to latest message affordance', () => {
    beforeEach(() => {
        document.body.innerHTML = `
            <div id="chatTab">
                <div class="content-wrapper">
                    <div class="chat-session-tabs-row">
                        <div id="chatSessionTabs"></div>
                    </div>
                    <div id="scrollableField"><div class="message-container">Existing message</div></div><div class="chat-composer"></div>
                </div>
            </div>
        `;
        Object.defineProperty(document.documentElement, 'scrollHeight', { value: 1200, configurable: true });
        Object.defineProperty(window, 'innerHeight', { value: 600, configurable: true });
        Object.defineProperty(window, 'scrollY', { value: 100, writable: true, configurable: true });
        document.getElementById('scrollableField').getBoundingClientRect = () => ({ bottom: 1000 - window.scrollY });
        document.querySelector('.chat-composer').getBoundingClientRect = () => ({ height: 100 });
        window.scrollTo = jest.fn(({ top }) => {
            window.scrollY = top;
        });
    });

    test('shows floating control only when conversation is away from the end', () => {
        const scrollableField = document.getElementById('scrollableField');
        __testOnly_updateScrollToEndButtonVisibility(scrollableField);
        const button = __testOnly_ensureScrollToEndButton(scrollableField);
        expect(button).toBeTruthy();
        expect(button.parentElement).toBe(document.querySelector('.chat-transcript-navigation'));
        expect(button.classList.contains('visible')).toBe(true);
        expect(button.getAttribute('aria-hidden')).toBe('false');

        window.scrollY = 524;
        __testOnly_updateScrollToEndButtonVisibility(scrollableField);
        expect(button.classList.contains('visible')).toBe(false);
        expect(button.getAttribute('aria-hidden')).toBe('true');
    });

    test.each([
        ['truly empty', ''],
        ['loading', '<div class="chat-session-loading">Loading conversations…</div>']
    ])('does not render the latest control for an %s conversation', (_label, content) => {
        const scrollableField = document.getElementById('scrollableField');
        scrollableField.innerHTML = content;

        __testOnly_updateScrollToEndButtonVisibility(scrollableField);

        expect(document.getElementById('chatScrollToEndButton')).toBeNull();
    });

    test('renders the control after a streamed message arrives in an empty conversation', () => {
        const scrollableField = document.getElementById('scrollableField');
        scrollableField.innerHTML = '';
        __testOnly_updateScrollToEndButtonVisibility(scrollableField);
        expect(document.getElementById('chatScrollToEndButton')).toBeNull();

        const message = document.createElement('div');
        message.className = 'chat-message assistant-message';
        scrollableField.appendChild(message);
        __testOnly_updateScrollToEndButtonVisibility(scrollableField);

        expect(document.getElementById('chatScrollToEndButton')).not.toBeNull();
    });

    test('removes a stale control when pagination or conversation replacement leaves no messages', () => {
        const scrollableField = document.getElementById('scrollableField');
        __testOnly_updateScrollToEndButtonVisibility(scrollableField);
        expect(document.getElementById('chatScrollToEndButton')).not.toBeNull();

        scrollableField.innerHTML = '<div class="chat-session-loading">Loading older messages…</div>';
        __testOnly_updateScrollToEndButtonVisibility(scrollableField);

        expect(document.getElementById('chatScrollToEndButton')).toBeNull();
    });

    test('clicking floating control scrolls to the latest message', () => {
        jest.useFakeTimers();

        const scrollableField = document.getElementById('scrollableField');
        const button = __testOnly_ensureScrollToEndButton(scrollableField);
        __testOnly_updateScrollToEndButtonVisibility(scrollableField);
        expect(button.classList.contains('visible')).toBe(true);

        button.click();

        expect(window.scrollTo).toHaveBeenCalledWith({
            top: 524,
            behavior: 'smooth'
        });

        jest.runOnlyPendingTimers();
        expect(__testOnly_scrollConversationToEnd(scrollableField, { smooth: false })).toBe(true);

        jest.useRealTimers();
    });

    test('shift-clicking floating control scrolls to the conversation list', () => {
        const scrollableField = document.getElementById('scrollableField');
        scrollableField.scrollTo = jest.fn();

        const sessionTabsRow = document.querySelector('.chat-session-tabs-row');
        sessionTabsRow.scrollIntoView = jest.fn();

        const button = __testOnly_ensureScrollToEndButton(scrollableField);
        __testOnly_updateScrollToEndButtonVisibility(scrollableField);
        button.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }));

        expect(sessionTabsRow.scrollIntoView).toHaveBeenCalledWith({
            behavior: 'smooth',
            block: 'start',
            inline: 'nearest'
        });
        expect(scrollableField.scrollTo).not.toHaveBeenCalled();
        expect(__testOnly_scrollConversationToSessionList({ smooth: false })).toBe(true);
    });
});

describe('chat narration playback duration', () => {
    afterEach(() => {
        __testOnly_resetChatTtsState();
        localStorage.clear();
        delete global.speechSynthesis;
        delete global.SpeechSynthesisUtterance;
        jest.useRealTimers();
    });

    test('does not cancel an active utterance when the narration target duration elapses', () => {
        jest.useFakeTimers();
        localStorage.setItem('chatTtsMaxSpeakingSeconds', '10');

        let utterance = null;
        global.speechSynthesis = {
            speaking: true,
            paused: false,
            cancel: jest.fn(),
            speak: jest.fn((value) => { utterance = value; }),
            pause: jest.fn(),
            resume: jest.fn(),
            getVoices: jest.fn(() => [])
        };
        global.SpeechSynthesisUtterance = function SpeechSynthesisUtterance(text) {
            this.text = text;
        };

        const button = document.createElement('button');
        __testOnly_toggleSpeakTurn('turn-long-speech', 'This narration should continue beyond ten seconds.', button);
        jest.advanceTimersByTime(150);
        expect(utterance).toBeTruthy();
        utterance.onstart?.();

        const cancellationCountAfterStart = global.speechSynthesis.cancel.mock.calls.length;
        jest.advanceTimersByTime(15000);

        expect(global.speechSynthesis.cancel).toHaveBeenCalledTimes(cancellationCountAfterStart);
        expect(button.textContent).toBe('Stop');
    });
});

describe('conversation LLM telemetry clipboard export', () => {
    beforeEach(() => {
        const { getCurrentUserConceptId } = require('../domUtils.js');
        const {
            getSessionScopedNamespace,
            getSessionScopedOrgContext
        } = require('../utils/sessionScopedStorage.js');

        document.body.innerHTML = '';
        __testOnly_clearLlmDebugData();
        __testOnly_setTranscriptTurns([]);
        __testOnly_setActiveChatSession('session-1684', 'Compact telemetry test session');

        getCurrentUserConceptId.mockReset();
        getSessionScopedNamespace.mockReset();
        getSessionScopedOrgContext.mockReset();

        getCurrentUserConceptId.mockReturnValue('#V#michael_witbrock');
        getSessionScopedNamespace.mockReturnValue('#V#michael_witbrock');
        getSessionScopedOrgContext.mockReturnValue({
            concept_id: '#V#university_of_auckland_strong_ai_lab'
        });
    });

    afterEach(() => {
        __testOnly_clearLlmDebugData();
        __testOnly_setTranscriptTurns([]);
        __testOnly_setActiveChatSession(null, null);
        delete global.fetch;
        document.body.innerHTML = '';
    });

    test('builds a compact locator payload with retrieval handles instead of debug blobs', () => {
        const firstTimestampMs = 1743760800000;
        const secondTimestampMs = firstTimestampMs + 60000;

        __testOnly_setTranscriptTurns([
            { sender: 'user', message: 'One' },
            { sender: 'assistant', message: 'Two' },
            { sender: 'assistant', message: 'Three' }
        ]);

        setLlmDebugDataForTurn('assistant-1743760800000', {
            timestamp: firstTimestampMs,
            request_id: 'req-1684-a',
            history_location: {
                session_id: 'session-1684',
                history_index: 4
            },
            model: 'gpt-5'
        });
        setLlmDebugDataForTurn('assistant-1743760860000', {
            timestamp: secondTimestampMs,
            turn_execution_diagnostics: {
                request_id: 'req-1684-b'
            },
            response: {
                content: 'hello'
            }
        });

        const payload = __testOnly_buildConversationLlmTelemetryLocatorPayload();

        expect(payload).toBeTruthy();
        expect(payload.schema_version).toBe('conversation_llm_telemetry_locator.v1');
        expect(payload.session_id).toBe('session-1684');
        expect(payload.session_name).toBe('Compact telemetry test session');
        expect(payload.namespace_context).toEqual({
            namespace: '#V#michael_witbrock',
            user_id: '#V#michael_witbrock',
            org_id: '#V#university_of_auckland_strong_ai_lab'
        });
        expect(payload.metadata).toMatchObject({
            total_turns: 2,
            llm_debug_turn_count: 2,
            transcript_turn_count: 3,
            assistant_transcript_turn_count: 2,
            has_partial_telemetry: false,
            missing_turn_telemetry_count: 0,
            turns_with_history_location_count: 1,
            turns_with_request_id_count: 2,
            turns_with_unavailable_locator_fields_count: 0,
            ordering: 'timestamp_then_turn_id'
        });
        expect(payload.turns).toHaveLength(2);
        expect(payload.turns[0]).toMatchObject({
            sequence: 1,
            turn_id: 'assistant-1743760800000',
            timestamp_utc: new Date(firstTimestampMs).toISOString(),
            history_location: {
                session_id: 'session-1684',
                history_index: 4
            },
            request_id: 'req-1684-a'
        });
        expect(payload.turns[0].mcp_access).toEqual({});
        expect(payload.turns[0].retrieval_status).toBe(
            'server_delegation_unavailable'
        );
        expect(payload.turns[1]).toMatchObject({
            sequence: 2,
            turn_id: 'assistant-1743760860000',
            timestamp_utc: new Date(secondTimestampMs).toISOString(),
            history_location: null,
            request_id: 'req-1684-b'
        });
        expect(payload.turns[0]).not.toHaveProperty('debug_data');
        expect(payload.turns[1]).not.toHaveProperty('debug_data');
    });

    test('counts partial locator coverage against assistant turns rather than the full transcript', () => {
        const timestampMs = 1743760800000;

        __testOnly_setTranscriptTurns([
            { sender: 'user', message: 'One' },
            { sender: 'assistant', message: 'Two' },
            { sender: 'assistant', message: 'Three' }
        ]);

        setLlmDebugDataForTurn('assistant-1743760800000', {
            timestamp: timestampMs,
            request_id: 'req-1684-partial',
            history_location: {
                session_id: 'session-1684',
                history_index: 6
            }
        });

        const payload = __testOnly_buildConversationLlmTelemetryLocatorPayload();

        expect(payload.metadata).toMatchObject({
            transcript_turn_count: 3,
            assistant_transcript_turn_count: 2,
            has_partial_telemetry: true,
            missing_turn_telemetry_count: 1,
            turns_with_unavailable_locator_fields_count: 0
        });
    });

    test('does not fabricate locator timestamps from client turn ids and marks unresolved handles explicitly', () => {
        __testOnly_setTranscriptTurns([
            { sender: 'assistant', message: 'Placeholder only' }
        ]);

        setLlmDebugDataForTurn('history-assistant-1', {
            history_location: {
                session_id: 'session-1684',
                history_index: 11
            }
        });

        const payload = __testOnly_buildConversationLlmTelemetryLocatorPayload();

        expect(payload.metadata).toMatchObject({
            transcript_turn_count: 1,
            assistant_transcript_turn_count: 1,
            has_partial_telemetry: true,
            missing_turn_telemetry_count: 0,
            turns_with_unavailable_locator_fields_count: 1
        });
        expect(payload.turns[0]).toMatchObject({
            sequence: 1,
            turn_id: 'history-assistant-1',
            timestamp_utc: null,
            history_location: {
                session_id: 'session-1684',
                history_index: 11
            },
            request_id: null,
            unavailable_locator_fields: ['timestamp_utc', 'request_id']
        });
    });

    test('wraps file-save export in a conversation info envelope', () => {
        const timestampMs = 1743760800000;
        jest.useFakeTimers().setSystemTime(Date.parse('2026-04-04T19:03:45.963Z'));

        try {
            __testOnly_setActiveChatSession('session-1684', 'Session 1684');
            setLlmDebugDataForTurn('assistant-1743760800000', {
                timestamp: timestampMs,
                request_id: 'req-1684-full',
                history_location: {
                    session_id: 'session-1684',
                    history_index: 7
                },
                model: 'gpt-5',
                response: {
                    content: 'full telemetry'
                }
            });

            const fullPayload = __testOnly_buildConversationLlmTelemetryPayload();
            const exportPayload = __testOnly_buildConversationTelemetryExportPayload();
            const locatorPayload = __testOnly_buildConversationLlmTelemetryLocatorPayload();

            expect(exportPayload.schema_version).toBe('conversation_info_export.v1');
            expect(exportPayload.session_id).toBe('session-1684');
            expect(exportPayload.session_name).toBe('Session 1684');
            expect(exportPayload.conversation_locator).toEqual(locatorPayload);
            expect(exportPayload.detailed_turn_telemetry).toEqual(fullPayload);
            expect(exportPayload.transcript_snapshot).toBeTruthy();
            expect(fullPayload.schema_version).toBe('conversation_llm_telemetry.v1');
            expect(fullPayload.turns[0].debug_data).toBeTruthy();
            expect(fullPayload.turns[0].debug_data.model).toBe('gpt-5');
            expect(locatorPayload.turns[0].debug_data).toBeUndefined();
            expect(locatorPayload.turns[0].request_id).toBe('req-1684-full');
        } finally {
            jest.useRealTimers();
        }
    });

    test('copies an access envelope without hydrating turn-level locator state', async () => {
        const writeText = jest.fn().mockResolvedValue(undefined);
        Object.assign(navigator, {
            clipboard: { writeText }
        });
        global.fetch = jest.fn((url) => {
            const parsed = new URL(url, 'http://localhost');
            if (parsed.pathname === '/von/history/telemetry_locator') {
                return Promise.resolve({
                    ok: false,
                    status: 404,
                    json: async () => ({
                        error: 'not_available'
                    })
                });
            }
            throw new Error(`Unexpected fetch: ${parsed.pathname}`);
        });

        __testOnly_setTranscriptTurns([
            { sender: 'assistant', message: 'Hydrate me' }
        ]);
        __testOnly_setActiveChatSession('session-1684', 'Session 1684');
        setLlmDebugDataForTurn('history-assistant-12', {
            history_location: {
                session_id: 'session-1684',
                history_index: 12
            }
        });

        const copied = await __testOnly_copyConversationInfoToClipboard();
        const copiedPayload = JSON.parse(writeText.mock.calls[0][0]);

        expect(copied).toBe(true);
        expect(global.fetch).toHaveBeenCalledTimes(1);
        expect(copiedPayload.metadata).toMatchObject({
            assistant_transcript_turn_count: 1,
            has_partial_telemetry: true,
            missing_turn_telemetry_count: 0,
            turns_with_unavailable_locator_fields_count: 1,
            authoritative_locator_available: false,
            access_payload_source: 'local_context_summary'
        });
        expect(copiedPayload.turns).toBeUndefined();
    });

    test('copies a local access envelope when the server locator fetch times out', async () => {
        jest.useFakeTimers();
        const writeText = jest.fn().mockResolvedValue(undefined);
        const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
        Object.assign(navigator, {
            clipboard: { writeText }
        });
        global.fetch = jest.fn((url, options = {}) => {
            const parsed = new URL(url, 'http://localhost');
            if (parsed.pathname !== '/von/history/telemetry_locator') {
                throw new Error(`Unexpected fetch: ${parsed.pathname}`);
            }
            return new Promise((resolve, reject) => {
                if (options.signal && typeof options.signal.addEventListener === 'function') {
                    options.signal.addEventListener('abort', () => {
                        const err = new Error('aborted');
                        err.name = 'AbortError';
                        reject(err);
                    }, { once: true });
                }
            });
        });

        __testOnly_setTranscriptTurns([
            { sender: 'assistant', message: 'Visible fallback copy' }
        ]);
        __testOnly_setActiveChatSession('session-1684', 'Session 1684');

        try {
            const copiedPromise = __testOnly_copyConversationInfoToClipboard();
            await Promise.resolve();
            jest.advanceTimersByTime(4000);
            const copied = await copiedPromise;
            const copiedPayload = JSON.parse(writeText.mock.calls[0][0]);

            expect(copied).toBe(true);
            expect(global.fetch).toHaveBeenCalledTimes(1);
            expect(writeText).toHaveBeenCalledTimes(1);
            expect(copiedPayload.metadata).toMatchObject({
                transcript_turn_count: 1,
                assistant_transcript_turn_count: 1,
                authoritative_locator_available: false,
                access_payload_source: 'local_context_summary'
            });
            expect(warnSpy).toHaveBeenCalledWith(
                '[chatTab] Server conversation telemetry locator timed out; using local fallback.',
                expect.objectContaining({
                    sessionId: 'session-1684',
                    timeoutMs: 4000
                })
            );
        } finally {
            warnSpy.mockRestore();
            jest.useRealTimers();
        }
    });

    test('exports rendered historical transcript when the in-memory transcript array is empty', async () => {
        const writeText = jest.fn().mockResolvedValue(undefined);
        Object.assign(navigator, {
            clipboard: { writeText }
        });
        document.body.innerHTML = `
            <div id="scrollableField">
                <div class="message-container user-turn" data-turn-id="user-history-1">
                    <div class="message-header"><span>User • 10:00 (history)</span></div>
                    <div class="chat-message-text">Loaded user request</div>
                </div>
                <div class="message-container assistant-turn" data-turn-id="assistant-history-1">
                    <div class="message-header"><span>Von • 10:01 (history)</span></div>
                    <div class="chat-message-text">Loaded assistant answer</div>
                </div>
            </div>
            <button id="exportConversationMarkdownBtn">MD</button>
        `;
        __testOnly_setTranscriptTurns([]);

        const snapshot = __testOnly_getConversationTranscriptTurnsSnapshot();
        const exportPayload = __testOnly_buildConversationTelemetryExportPayload();
        exportConversationMarkdown();
        await Promise.resolve();

        expect(snapshot).toHaveLength(2);
        expect(snapshot.map((turn) => turn.source)).toEqual(['visible_dom', 'visible_dom']);
        expect(exportPayload.transcript_snapshot.metadata).toMatchObject({
            total_turns: 2,
            source: 'visible_dom'
        });
        expect(exportPayload.transcript_snapshot.turns.map((turn) => turn.content)).toEqual([
            'Loaded user request',
            'Loaded assistant answer'
        ]);
        expect(writeText).toHaveBeenCalledTimes(1);
        expect(writeText.mock.calls[0][0]).toContain('Loaded user request');
        expect(writeText.mock.calls[0][0]).toContain('Loaded assistant answer');
    });

    test('copies a conversation telemetry access envelope to the clipboard instead of the full telemetry blob', async () => {
        const timestampMs = 1743760800000;
        const writeText = jest.fn().mockResolvedValue(undefined);
        Object.assign(navigator, {
            clipboard: { writeText }
        });
        global.fetch = jest.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => ({
                schema_version: 'conversation_llm_telemetry_locator.v1',
                generated_at_utc: '2026-04-04T19:03:45.963Z',
                session_id: 'session-1684',
                session_name: 'Session 1684',
                namespace_context: {
                    namespace: '#V#michael_witbrock',
                    user_id: '#V#michael_witbrock',
                    org_id: '#V#university_of_auckland_strong_ai_lab'
                },
                metadata: {
                    total_turns: 1,
                    llm_debug_turn_count: 1,
                    transcript_turn_count: 0,
                    assistant_transcript_turn_count: 0,
                    has_partial_telemetry: false,
                    missing_turn_telemetry_count: 0,
                    turns_with_history_location_count: 1,
                    turns_with_request_id_count: 1,
                    turns_with_unavailable_locator_fields_count: 0,
                    ordering: 'history_index'
                },
                turns: [
                    {
                        turn_id: 'assistant-1743760800000',
                        request_id: 'req-1684-copy',
                        history_location: {
                            session_id: 'session-1684',
                            history_index: 9
                        }
                    }
                ]
            })
        });

        setLlmDebugDataForTurn('assistant-1743760800000', {
            timestamp: timestampMs,
            request_id: 'req-1684-copy',
            history_location: {
                session_id: 'session-1684',
                history_index: 9
            },
            model: 'gpt-5',
            tool_invocations: [
                { tool_name: 'turn_execution_get_diagnostics' }
            ]
        });

        __testOnly_setActiveChatSession('session-1684', 'Session 1684');

        const copied = await __testOnly_copyConversationInfoToClipboard();
        const copiedPayload = JSON.parse(writeText.mock.calls[0][0]);
        const accessPayload = __testOnly_buildConversationTelemetryAccessPayload({
            locatorPayload: {
                schema_version: 'conversation_llm_telemetry_locator.v1',
                generated_at_utc: '2026-04-04T19:03:45.963Z',
                session_id: 'session-1684',
                session_name: 'Session 1684',
                namespace_context: {
                    namespace: '#V#michael_witbrock',
                    user_id: '#V#michael_witbrock',
                    org_id: '#V#university_of_auckland_strong_ai_lab'
                },
                metadata: {
                    total_turns: 1,
                    llm_debug_turn_count: 1,
                    transcript_turn_count: 0,
                    assistant_transcript_turn_count: 0,
                    has_partial_telemetry: false,
                    missing_turn_telemetry_count: 0,
                    turns_with_history_location_count: 1,
                    turns_with_request_id_count: 1,
                    turns_with_unavailable_locator_fields_count: 0
                }
            }
        });
        const fullPayload = __testOnly_buildConversationTelemetryExportPayload();

        expect(copied).toBe(true);
        expect(writeText).toHaveBeenCalledTimes(1);
        expect(copiedPayload.schema_version).toBe('conversation_telemetry_access.v1');
        expect(copiedPayload.metadata.authoritative_locator_available).toBe(true);
        expect(copiedPayload.metadata.access_payload_source).toBe('authoritative_locator');
        expect(copiedPayload.turns).toBeUndefined();
        expect(copiedPayload.mcp_access).toEqual({});
        expect(copiedPayload.retrieval_status).toBe(
            'server_delegation_unavailable'
        );
        expect(copiedPayload.agent_instructions.steps).toHaveLength(1);
        expect(copiedPayload).toEqual(expect.objectContaining({
            session_id: accessPayload.session_id,
            session_name: accessPayload.session_name,
            namespace_context: accessPayload.namespace_context,
            mcp_access: accessPayload.mcp_access,
            agent_instructions: accessPayload.agent_instructions
        }));
        expect(fullPayload.conversation_locator.turns[0].debug_data).toBeUndefined();
        expect(fullPayload.detailed_turn_telemetry.turns[0].debug_data).toBeTruthy();
        expect(fullPayload.detailed_turn_telemetry.turns[0].debug_data.tool_invocations).toBeTruthy();
    });

    test('fails gracefully when no conversation info is available', async () => {
        const writeText = jest.fn().mockResolvedValue(undefined);
        Object.assign(navigator, {
            clipboard: { writeText }
        });

        __testOnly_setActiveChatSession(null, null);
        __testOnly_setTranscriptTurns([]);
        __testOnly_clearLlmDebugData();
        const payload = __testOnly_buildConversationLlmTelemetryLocatorPayload();
        const copied = await __testOnly_copyConversationInfoToClipboard();

        expect(payload).toBeNull();
        expect(copied).toBe(false);
        expect(writeText).not.toHaveBeenCalled();
    });
});
