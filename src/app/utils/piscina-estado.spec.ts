import { RANGO_CLORO, RANGO_PH, fueraDeRango, parametrosFueraDeRango } from './piscina-estado';

describe('fueraDeRango', () => {
  it('una lectura que falta no está fuera de rango', () => {
    expect(fueraDeRango(null, RANGO_PH)).toBe(false);
    expect(fueraDeRango(undefined, RANGO_CLORO)).toBe(false);
  });

  it('detecta valores por debajo y por encima', () => {
    expect(fueraDeRango(6.9, RANGO_PH)).toBe(true);
    expect(fueraDeRango(8.1, RANGO_PH)).toBe(true);
    expect(fueraDeRango(0, RANGO_CLORO)).toBe(true);
  });

  it('acepta los extremos del rango', () => {
    expect(fueraDeRango(RANGO_PH.min, RANGO_PH)).toBe(false);
    expect(fueraDeRango(RANGO_CLORO.max, RANGO_CLORO)).toBe(false);
  });
});

describe('parametrosFueraDeRango', () => {
  it('una piscina sin lecturas no sale como fuera de rango', () => {
    expect(parametrosFueraDeRango({})).toBe(false);
  });

  it('basta con un parámetro malo', () => {
    expect(parametrosFueraDeRango({ pHAgua: 7.4, nivelCloro: 0.2 })).toBe(true);
  });
});
