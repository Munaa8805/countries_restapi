/**
 * Rounds an amount to whole cents, hiding floating point noise (0.1 + 0.2 -> 0.3).
 * @param {number} amount
 * @returns {number}
 */
export const roundMoney = (amount) => Math.round(amount * 100) / 100;

/**
 * Price of a cart or order line.
 * @param {number} price - Unit price.
 * @param {number} quantity
 * @returns {number}
 */
export const lineTotal = (price, quantity) => roundMoney(price * quantity);

/**
 * Adds up amounts.
 * @param {number[]} amounts
 * @returns {number}
 */
export const sumMoney = (amounts) => roundMoney(amounts.reduce((sum, amount) => sum + amount, 0));
