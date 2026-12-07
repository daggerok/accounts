/// <reference lib="esnext" />
// Answers of mykplan's Transaction History in the page's shape (12 cells a row, the fund on the first row of its block,
// seen live 2026-11-30), every fund, unit, price and amount made up
export const row = (fund: string, date: string, pay: string, type: string, units: string, price: string, amount: string): string =>
  `<tr><td></td><td>${fund}</td><td></td><td>${date}</td><td></td><td>${pay}</td><td></td><td>${type}</td><td>${units}</td><td>${price}</td><td>${amount}</td><td></td></tr>`;
export const page = (rows: string[]): string => `<html><body><table><tr><td></td><td>Investment Fund</td><td></td><td>Activity Date</td><td></td><td>Pay Check Date</td><td></td><td>Transaction Type</td><td>Unit/Share Balance</td><td>Price</td><td>Amount</td><td></td></tr>${rows.join('')}</table></body></html>`;
/** "2026-11-24" -> "11/24/2026", the page's spelling of a day */
export const usDate = (iso: string): string => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}/${iso.slice(0, 4)}`;
/**
 * The answer of a one-day window: each fund's beginning and ending balance on that day (units, price), the
 * transactions of that day (whole rows) under the first fund
 */
export const dayPage = (day: string, funds: Array<[fund: string, units: number, price: number]>, txns: string[] = []): string =>
  page(funds.flatMap(([fund, units, price], i) => {
    const amount = `$${(units * price).toFixed(2)}`;
    return [row(fund, usDate(day), '', 'Beginning Balance', units.toFixed(3), price.toFixed(4), amount)].concat(i === 0 ? txns : [], [row('', usDate(day), '', 'Ending Balance', units.toFixed(3), price.toFixed(6), amount)]);
  }));
