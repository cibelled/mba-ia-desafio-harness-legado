// Regras próprias do ESLint. O prefixo diz a qual gate a mensagem pertence (ver scripts/gates.mjs).

export const enderecoFixo =
  /(?<![\w.-])(?:localhost|127(?:\.\d{1,3}){3}|0\.0\.0\.0|10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2}|\[::1?\]):\d+|(?<![\w.])\/tmp(?:\/|$)/i

const EMBRULHOS = new Set(['TSAsExpression', 'TSNonNullExpression', 'TSSatisfiesExpression', 'TSTypeAssertion', 'ChainExpression'])

function desembrulhar(no) {
  while (EMBRULHOS.has(no.type)) no = no.expression
  return no
}

function embrulhado(no) {
  while (EMBRULHOS.has(no.parent.type)) no = no.parent
  return no
}

function textoFixo(no) {
  if (no.type === 'Literal' && typeof no.value === 'string') return no.value
  if (no.type === 'TemplateLiteral' && no.expressions.length === 0) return no.quasis[0].value.cooked
  return null
}

// Nome da propriedade de a.b, a['b'] ou { b: x }; null quando só se sabe em execução.
const nomeDoMembro = (no) => (no.computed ? textoFixo(no.property) : no.property.name)
const nomeDaChave = (no) => (!no.computed && no.key.type === 'Identifier' ? no.key.name : textoFixo(no.key))

// Referências a um global de verdade, sem as variáveis locais de mesmo nome.
function referenciasGlobais(sourceCode, nomes) {
  const global = sourceCode.scopeManager.globalScope
  const semDono = [...global.variables].filter((v) => v.defs.length === 0).flatMap((v) => v.references)
  return new Set([...global.through, ...semDono].map((r) => r.identifier).filter((id) => nomes.includes(id.name)))
}

const eProcess = (fonte) => fonte === 'process' || fonte === 'node:process'

const processEnv = {
  meta: { type: 'problem', schema: [] },
  create(context) {
    const acusar = (node, message) => context.report({ node, message })

    // "process" só pode aparecer como process.algo, com algo conhecido e diferente de env.
    function conferir(no) {
      const alvo = embrulhado(no)
      const pai = alvo.parent
      if (pai.type === 'MemberExpression' && pai.object === alvo) {
        const nome = nomeDoMembro(pai)
        if (nome === 'env') acusar(pai, 'process.env fora de api/src/config/')
        else if (nome === null) acusar(pai, 'acesso dinâmico a process fora de api/src/config/')
      } else if (pai.type === 'TSQualifiedName') {
        if (pai.right.name === 'env') acusar(pai, 'process.env fora de api/src/config/')
      } else if (pai.type !== 'TSTypeQuery' && !(pai.type === 'UnaryExpression' && pai.operator === 'typeof')) {
        acusar(no, 'process copiado, desestruturado ou passado adiante fora de api/src/config/')
      }
    }

    const conferirFonte = (node, fonte) => {
      if (fonte && eProcess(textoFixo(fonte))) acusar(node, 'import do módulo process fora de api/src/config/')
    }

    return {
      'Program:exit'() {
        for (const id of referenciasGlobais(context.sourceCode, ['process'])) conferir(id)
        for (const id of referenciasGlobais(context.sourceCode, ['globalThis', 'global'])) {
          const pai = embrulhado(id).parent
          const padrao = pai.type === 'VariableDeclarator' ? pai.id : pai.type === 'AssignmentExpression' ? pai.left : null
          if (padrao?.type === 'ObjectPattern' && padrao.properties.some((p) => p.type === 'RestElement' || nomeDaChave(p) === 'process')) {
            acusar(padrao, 'process desestruturado de globalThis fora de api/src/config/')
          }
        }
      },
      // globalThis.process, e também o de um apelido: const g = globalThis; g.process.env
      MemberExpression(no) {
        if (nomeDoMembro(no) !== 'process') return
        const dono = desembrulhar(no.object)
        const alvo = embrulhado(no)
        const env = alvo.parent.type === 'MemberExpression' && alvo.parent.object === alvo && nomeDoMembro(alvo.parent) === 'env'
        if (env || (dono.type === 'Identifier' && (dono.name === 'globalThis' || dono.name === 'global'))) conferir(no)
      },
      ImportDeclaration: (no) => conferirFonte(no, no.source),
      ExportNamedDeclaration: (no) => conferirFonte(no, no.source),
      ExportAllDeclaration: (no) => conferirFonte(no, no.source),
      ImportExpression: (no) => conferirFonte(no, no.source),
      TSExternalModuleReference: (no) => conferirFonte(no, no.expression),
      TSImportType: (no) => conferirFonte(no, no.source),
      CallExpression(no) {
        if (no.callee.type === 'Identifier' && no.callee.name === 'require' && no.arguments[0]) conferirFonte(no, no.arguments[0])
      },
    }
  },
}

const importMeta = {
  meta: { type: 'problem', schema: [] },
  create: (context) => ({
    MetaProperty(node) {
      if (node.meta.name === 'import') context.report({ node, message: 'import.meta fora de web/src/config/' })
    },
  }),
}

// Junta textos somados e templates; o que só se sabe em execução vira \0.
function montar(no) {
  if (no.type === 'Literal') return String(no.value)
  if (no.type === 'TemplateLiteral') return no.quasis.map((q, i) => q.value.cooked + (no.expressions[i] ? montar(no.expressions[i]) : '')).join('')
  if (no.type === 'BinaryExpression' && no.operator === '+') return montar(no.left) + montar(no.right)
  return '\0'
}

const endereco = {
  meta: { type: 'problem', schema: [] },
  create(context) {
    const conferir = (node, texto) => {
      const achado = texto.match(enderecoFixo)
      if (achado) context.report({ node, message: `endereço fixo "${achado[0]}" fora de config/` })
    }
    const montavel = (no) => {
      const pai = no.parent
      const dentroDeOutro = (pai.type === 'BinaryExpression' && pai.operator === '+') || pai.type === 'TemplateLiteral'
      if (!dentroDeOutro) conferir(no, montar(no))
    }
    return { Literal: montavel, TemplateLiteral: montavel, 'BinaryExpression[operator="+"]': montavel, JSXText: (no) => conferir(no, no.value) }
  },
}

// O knip deixa de acusar export marcado com estas tags, sem avisar.
const tagsDoKnip = {
  meta: { type: 'problem', schema: [] },
  create: (context) => ({
    Program() {
      for (const comentario of context.sourceCode.getAllComments()) {
        const tag = comentario.type === 'Block' && comentario.value.match(/@(?:public|beta|alias|internal)\b/)
        if (tag) context.report({ loc: comentario.loc, message: `a tag ${tag[0]} esconde export sem uso do knip` })
      }
    },
  }),
}

export default {
  g2: { rules: { 'tags-do-knip': tagsDoKnip } },
  g5: { rules: { 'process-env': processEnv, 'import-meta': importMeta } },
  r2: { rules: { 'endereco-fixo': endereco } },
}
