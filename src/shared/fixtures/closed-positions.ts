/// <reference lib="esnext" />
// The answer of Fidelity's closedpositions POST in the shape seen live on 2026-12-18 (rowData rows with { val, disp }
// cells, actGroupData per account with the detail of each term), every account, name, symbol and amount made up
const v = (val: unknown, disp: string) => ({ val, disp });
const EMPTY = { val: '', disp: '--' };
const META = { isEligibleForLots: true, acctType: 'Brokerage' };

export const CLOSED_POSITIONS: unknown = {
  rowData: [
    { actNum: 'X00001111', actNam: 'Demo', rowType: 'POSITION', sym: { name: 'AAAA', desc: 'AAAA DEMO CORP', cusip: '000000AA1' }, cstBasCloPos: v(100, '$100.00'), proceedsAmt: v(130.5, '$130.50'), stGL: v(10.5, '+$10.50'), ltGL: v(20, '+$20.00'), totGLCloPos: v(30.5, '+$30.50'), meta: { ...META } },
    { actNum: 'X00001111', actNam: 'Demo', rowType: 'POSITION', sym: { name: 'BBBB', desc: 'BBBB DEMO INC', cusip: '000000BB2' }, cstBasCloPos: v(50, '$50.00'), proceedsAmt: v(45, '$45.00'), stGL: v(-5, '-$5.00'), ltGL: { ...EMPTY }, totGLCloPos: v(-5, '-$5.00'), meta: { ...META } },
    { actNum: 'X00001111', actNam: 'Demo', rowType: 'ACCOUNT_TOTAL', cstBasCloPos: { ...EMPTY }, proceedsAmt: { ...EMPTY }, stGL: v(5.5, '+$5.50'), ltGL: v(20, '+$20.00'), totGLCloPos: v(25.5, '+$25.50') },
    { rowType: 'SPACER' },
    { actNum: 'X00002222', actNam: 'Demo ROTH IRA', rowType: 'POSITION', sym: { name: 'CCCC', desc: 'CCCC DEMO ETF', cusip: '000000CC3' }, cstBasCloPos: v(40, '$40.00'), proceedsAmt: v(52.25, '$52.25'), stGL: { ...EMPTY }, ltGL: v(12.25, '+$12.25'), totGLCloPos: v(12.25, '+$12.25'), meta: { ...META } },
    { actNum: 'X00002222', actNam: 'Demo ROTH IRA', rowType: 'ACCOUNT_TOTAL', cstBasCloPos: { ...EMPTY }, proceedsAmt: { ...EMPTY }, stGL: { ...EMPTY }, ltGL: v(12.25, '+$12.25'), totGLCloPos: v(12.25, '+$12.25') },
    { rowType: 'SPACER' },
    { actNum: 'X00003333', actNam: 'Demo Two', rowType: 'NO_CLOSED_POSITIONS' },
    { rowType: 'GRAND_TOTAL', cstBasCloPos: { ...EMPTY }, proceedsAmt: { ...EMPTY }, stGL: v(5.5, '+$5.50'), ltGL: v(32.25, '+$32.25'), totGLCloPos: v(37.75, '+$37.75') },
  ],
  actGroupData: {
    X00001111: {
      stGL: { val: 5.5, disp: '+$5.50', detail: { realizedGain: { val: 10.5 }, realizedLoss: { val: -5 }, disallowedLoss: { val: 2 }, totalGainLoss: { val: 5.5 } } },
      ltGL: { val: 20, disp: '+$20.00', detail: { realizedGain: { val: 20 }, realizedLoss: { val: '' }, disallowedLoss: { val: '' }, totalGainLoss: { val: 20 } } },
      totGLCloPos: { val: 25.5 },
    },
    X00002222: { stGL: { ...EMPTY }, ltGL: { val: 12.25 }, totGLCloPos: { val: 12.25 } },
    X00003333: { stGL: { ...EMPTY }, ltGL: { ...EMPTY }, totGLCloPos: { ...EMPTY } },
  },
};
