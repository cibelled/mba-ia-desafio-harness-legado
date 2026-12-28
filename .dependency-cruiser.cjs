// Regras de camada. O nome de cada regra é o ID do gate.

// Casa o pacote em node_modules, o não resolvido, os subcaminhos (openai/resources) e o @types.
function pacote(nome) {
  const tipos = `@types/${nome.replace(/^@/, '').replace('/', '__')}`
  return [nome, tipos].map((n) => `(^|/)${n.replaceAll('.', '\\.')}(/|$)`).map((p) => p.replace('(^|/)', '(^|(^|/)node_modules/)'))
}

const prisma = [...pacote('@prisma/client'), '(^|/)\\.prisma/client(/|$)']
const openai = pacote('openai')
const express = [...pacote('express'), ...pacote('express-serve-static-core'), ...pacote('multer')]

const regra = (name, comment, from, to) => ({ name, comment, severity: 'error', from, to })

module.exports = {
  forbidden: [
    regra('G4', 'http/ não fala com o banco', { path: '^api/src/http/' }, { path: [...prisma, '^api/src/repositories/'] }),
    regra('G6', 'services/ não conhece o Express nem http/', { path: '^api/src/services/' }, { path: [...express, '^api/src/http/'] }),
    regra('G7', 'openai só em api/src/integrations/', { pathNot: '^api/src/integrations/' }, { path: openai }),
    regra('G8', 'web/ não importa arquivos de api/', { path: '^web/' }, { path: ['^api/', '^(\\.\\./)+api/(src|prisma|test|node_modules)/', ...pacote('balcao-api')] }),
    regra('G9', 'sem import circular', { path: '^(api|web)/src/' }, { circular: true }),
    regra('R1', '@prisma/client só em api/src/repositories/', { path: '^api/src/', pathNot: '^api/src/repositories/' }, { path: prisma }),
  ],
  options: {
    doNotFollow: { path: '(^|/)node_modules/' },
    // Conta import só de tipo, que some depois da compilação.
    tsPreCompilationDeps: true,
    detectJSDocImports: true,
    detectImportsInAmbientModules: true,
    exoticRequireStrings: ['module.require', 'require.resolve', 'vi.mock', 'vi.importActual'],
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
      mainFields: ['module', 'main', 'types', 'typings'],
    },
  },
}
