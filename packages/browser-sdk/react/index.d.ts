import type { ReactElement } from 'react';
import type { RecoveryClient } from '../dist/sdk/index.js';
export interface FiberRecoveryPanelProps { client: RecoveryClient }
export function FiberRecoveryPanel(props: FiberRecoveryPanelProps): ReactElement;
import type { CompanionState, SyncCompanion } from '../dist/sdk/sync.js';
export function useCompanion(companion: SyncCompanion): CompanionState;
export function CompanionView(props: { companion: SyncCompanion }): ReactElement;
