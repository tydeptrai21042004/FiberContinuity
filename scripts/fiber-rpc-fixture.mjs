/**
 * Minimal CKB RPC stand-in so the REAL Fiber WASM node can start without internet.
 * It answers "this is Testnet, synced" and resolves the contract type IDs the node asks
 * for. It never simulates balances, channels, peers or transactions.
 */
export async function installRpcFixture(context, rpcUrl) {
  let cells = 0; const unknown = new Set();
  const answer = call => {
    const base = { jsonrpc: '2.0', id: call.id };
    if (call.method === 'get_blockchain_info') return { ...base, result: { chain: 'ckb_testnet', is_initial_block_download: false, median_time: '0x18c8312a000', epoch: '0x1', difficulty: '0x1', alerts: [] } };
    if (call.method === 'get_tip_block_number') return { ...base, result: '0x100' };
    if (call.method === 'get_cells') { cells++; return { ...base, result: { last_cursor: '0x', objects: [{ block_number: '0x10', tx_index: '0x0', output_data: '0x', out_point: { index: '0x0', tx_hash: '0x' + String(cells).padStart(64, '0') }, output: { capacity: '0x174876e800', lock: { args: '0x', code_hash: '0x' + '00'.repeat(32), hash_type: 'data' }, type: call.params[0].script } }] } }; }
    unknown.add(call.method); return { ...base, result: null };
  };
  await context.route(new URL(rpcUrl).origin + '/**', route => {
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'cross-origin-resource-policy': 'cross-origin' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const body = route.request().postDataJSON();
    return route.fulfill({ headers, json: Array.isArray(body) ? body.map(answer) : answer(body) });
  });
  return { unknown };
}
