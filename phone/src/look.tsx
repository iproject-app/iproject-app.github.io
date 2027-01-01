import { createContext, useContext } from 'react';

const white = { back: '#ffffff', text: '#000000', soft: '#595959', rule: '#c9c9c9', sheet: '#ffffff', quiet: '#ebebeb', edge: '#ffffff', ask: '#a15c00', good: '#12803c' };
const black: Look = { back: '#000000', text: '#ffffff', soft: '#b3b3b3', rule: '#484848', sheet: '#1a1a1a', quiet: '#353535', edge: '#5c5c5c', ask: '#ffb020', good: '#34c76a' };

export type Look = typeof white;
export const looks = { white, black };
export const LookContext = createContext<Look>(white);
export const useLook = () => useContext(LookContext);

export const font = { text: 'AvenirNext-Regular', medium: 'AvenirNext-Medium', bold: 'AvenirNext-DemiBold', read: 'Charter' };
/** The space at the sides of a screen. */
export const SIDE = 22;
