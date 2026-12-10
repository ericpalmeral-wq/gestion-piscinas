import { numeroDeMediciones, soloRellenado } from './libro';

describe('soloRellenado', () => {
  it('quita lo que no se ha rellenado y conserva los ceros medidos', () => {
    expect(soloRellenado({ fecha: '2026-12-10', ph: null, turbidezNTU: 0, color: '  ', olor: undefined, temperaturaAguaC: NaN }))
      .toEqual({ fecha: '2026-12-10', turbidezNTU: 0 });
  });

  it('conserva un «No» comprobado', () => {
    expect(soloRellenado({ transparenciaCorrecta: false })).toEqual({ transparenciaCorrecta: false });
  });
});

describe('numeroDeMediciones', () => {
  it('un control con solo fecha, hora, vaso y observaciones no tiene mediciones', () => {
    expect(numeroDeMediciones({ fecha: '2026-12-10', hora: '09:00', idVaso: 'v', observaciones: 'x', ph: null })).toBe(0);
  });

  it('cuenta lo medido, incluido un 0', () => {
    expect(numeroDeMediciones({ fecha: '2026-12-10', ph: 7.4, legionellaUfcL: 0 })).toBe(2);
  });
});
