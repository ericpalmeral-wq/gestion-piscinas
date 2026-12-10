import { fragmentar, resolverTexto } from './plantilla';

describe('resolverTexto', () => {
  it('sustituye las variables con valor', () => {
    expect(resolverTexto('Hola {{cliente}}', { cliente: 'Ana' })).toBe('Hola Ana');
  });

  it('deja tal cual las variables sin valor', () => {
    expect(resolverTexto('Cuota: {{cuota}}', { cuota: '' })).toBe('Cuota: {{cuota}}');
    expect(resolverTexto('{{ desconocida }}', {})).toBe('{{ desconocida }}');
  });

  it('no sustituye propiedades heredadas como constructor', () => {
    expect(resolverTexto('{{constructor}} {{toString}}', {})).toBe('{{constructor}} {{toString}}');
  });
});

describe('fragmentar', () => {
  it('marca las variables que faltan, incluidas las heredadas', () => {
    expect(fragmentar('A {{cliente}} {{constructor}}', { cliente: 'Ana' })).toEqual([
      { texto: 'A ' },
      { texto: 'Ana' },
      { texto: ' ' },
      { texto: 'constructor', falta: true },
    ]);
  });
});
