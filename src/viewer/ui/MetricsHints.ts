/// <reference lib="esnext" />
// The tooltips of the Metrics cards for a reader who has never met these words (owner 2026-12-26: "this must be shown with
// the context ... for people without knowledge"): what the number answers, an example or how to read it, what to do with
// it, and only then how it is counted. The formulas are in the Guide (guide-words.ts). Every t() key is a plain literal
import { t } from '../app/i18n';

const paragraphs = (...lines: string[]): string => lines.join('\n\n');

export const TWR_HINT = (): string => paragraphs(
  t('How well your investments did, whatever you put in or took out. When you add $1,000 the balance grows, but that is not a profit, so TWR leaves it out'),
  t('Example: +10% means that $100 kept in the portfolio for the whole period became $110'),
  t('How to use it: compare it with the S&P 500 beside it. Higher - you did better than the US market, lower - worse. The S&P 500 is counted without its dividends, so it looks a little weaker than it was'),
  t('It starts at the last balance on or before the first day of the period'),
);

export const XIRR_HINT = (): string => paragraphs(
  t('What your own money earned, with the day of every deposit and withdrawal taken into account. TWR rates the investments, XIRR also shows whether you added money at a good time'),
  t('Example: XIRR below TWR (for more than a year, below the TWR per year) means that much of your money came in before a fall or after most of the rise. Above it - before a rise'),
  t('How to use it: compare it with the same money in SPY beside it - what you would have if every deposit had bought an S&P 500 fund on the same day (without dividends)'),
  t('For a year or longer it is a rate per year, for a shorter period the result of that period. The label says which'),
);

export const PE_HINT = (): string => paragraphs(
  t('How many dollars you pay for $1 of the yearly profit of your companies. It shows how expensive your stocks are'),
  t('Example: 20x means $20 paid for each $1 of profit a year'),
  t('How to read it: a high P/E usually means that buyers expect the profit to grow, a low one that they expect little growth or see problems. Neither is good or bad by itself: compare a company with others of its industry. The mark at 35x is only the middle of the scale, not a norm'),
  t('Counted for stocks only, the bigger the position the more it weighs. Companies without a profit, funds and cash are left out'),
);

export const BETA_HINT = (): string => paragraphs(
  t('How strongly your portfolio moves when the whole US market (the S&P 500) moves. The number is called beta'),
  t('Example: with a beta of 1.3, when the market falls 10% the portfolio falls about 13% on average, and it rises more too. With 0.5 it moves about half as much'),
  t('How to read it: 1 - like the market, above 1 - bigger swings, below 1 - calmer, 0 - like cash'),
  t('How to use it: think of a market fall of 20% and multiply it by your beta. If such a loss is too much for you, the portfolio is too risky for you. Beta comes from past prices and does not see trouble in a single company'),
);

export const SHARPE_HINT = (): string => paragraphs(
  t('Was the risk worth it? It compares what you earned above a safe place for cash (the money market fund SPAXX) with how much your balance jumped from day to day'),
  t('Example: two portfolios both earned 10%, one smoothly, the other with big jumps. The smooth one has the higher Sharpe: the same money with less stress'),
  t('How to read it: below 0 - cash would have paid more, 0 to 1 - little reward for the risk, 1 to 2 - good, 2 to 3 - very good, 3 and more - excellent. A rule of thumb, not a standard'),
  t('How to use it: compare it with your own earlier number or with another portfolio over the same year. It describes the last year, not the next one'),
);

export const SORTINO_HINT = (): string => paragraphs(
  t('The same question as Sharpe - was the risk worth it? - but only the bad days count as risk. Sharpe also counts sharp rises as risk, although nobody minds those'),
  t('Example: a portfolio that often jumps up and rarely falls gets a middling Sharpe and a high Sortino'),
  t('How to read it: below 0 - cash would have paid more, 0 to 1 - little reward for the falls, 1 to 2 - good, 2 to 3 - very good, 3 and more - excellent. A rule of thumb, not a standard'),
  t('How to use it: compare it only with another Sortino, not with a Sharpe - in a good year Sortino is usually the higher of the two. A bad day is a day that earned less than SPAXX pays, over the last year'),
);
