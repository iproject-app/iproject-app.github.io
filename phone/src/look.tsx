import { createContext, useContext } from 'react';

const white = { dark: false, back: '#ffffff', text: '#000000', soft: '#595959', rule: '#c9c9c9', sheet: '#ffffff', quiet: '#ebebeb', low: '#ebebeb', edge: '#ffffff', ask: '#a15c00', good: '#12803c', gone: '#b3261e' };
const black: Look = { dark: true, back: '#000000', text: '#ffffff', soft: '#b3b3b3', rule: '#484848', sheet: '#1a1a1a', quiet: '#353535', low: '#353535', edge: '#5c5c5c', ask: '#ffb020', good: '#34c76a', gone: '#ffb4ab' };
const blue: Look = { dark: true, back: '#1a4cd1', text: '#ffffff', soft: '#dbe6ff', rule: '#5f86e8', sheet: '#153c9f', quiet: '#3a5fc0', low: '#1438a0', edge: '#6f93ee', ask: '#ffd36b', good: '#9df0bf', gone: '#ffcdc7' };

/** `quiet` is for buttons on a sheet, `low` for those on the list behind it. */
export type Look = typeof white;
export const looks = { white, black, blue };
export type LookName = keyof typeof looks;
export const LookContext = createContext<Look>(white);
export const useLook = () => useContext(LookContext);

export const font = { text: 'AvenirNext-Regular', medium: 'AvenirNext-Medium', bold: 'AvenirNext-DemiBold', read: 'Charter' };
/** The space at the sides of a screen. */
export const SIDE = 22;
