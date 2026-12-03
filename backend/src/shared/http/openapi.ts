import type { FastifyDynamicSwaggerOptions } from '@fastify/swagger';
import { parseEnv, type EnvConfig } from '../../config/env.js';
import { SESSION_COOKIE_NAME } from '../../modules/auth/session.manager.js';

type OpenApiDocument = NonNullable<FastifyDynamicSwaggerOptions['openapi']>;

export const OPENAPI_SECURITY_SCHEME = 'sessionCookie';

export function buildOpenApiDocument(env: EnvConfig = parseEnv()): OpenApiDocument {
  return {
    openapi: '3.0.3',
    info: {
      title: 'Valimenta API',
      version: '1.0.0',
      description: [
        'API REST do Valimenta — Sistema de Controle Doméstico de Validade de Alimentos.',
        '',
        '**Autenticação:** após `POST /api/auth/register` ou `POST /api/auth/login`, o servidor',
        `grava um JWT em Cookie HttpOnly \`${SESSION_COOKIE_NAME}\` (escopo \`/\`, SameSite=Lax).` +
          ' Os endpoints protegidos exigem esse cookie; `contaId` nunca é aceito',
        'no body, query ou params (RN17, RNF06).',
        '',
        '**Datas:** todas as datas de calendário usam o formato puro `YYYY-MM-DD`, sem fuso',
        'horário. A data de referência é sempre a do servidor (RN01, RN10, RN16).',
        '',
        '**Erros:** respostas de erro seguem o formato `{ code, message, issues? }`.',
      ].join('\n'),
    },
    servers: [{ url: env.API_BASE_URL, description: 'Desenvolvimento local' }],
    tags: [
      { name: 'Saúde', description: 'Verificação de disponibilidade do serviço.' },
      {
        name: 'Autenticação',
        description: 'Cadastro, login, consulta da sessão e logout (US01–US04).',
      },
      { name: 'Categorias', description: 'Catálogo de categorias de alimentos (US09).' },
      {
        name: 'Alimentos',
        description: 'Cadastro, consulta, edição e abertura de lotes de alimentos (US05–US08).',
      },
      {
        name: 'Movimentações',
        description: 'Baixas por consumo/descarte e histórico imutável (US14, US15).',
      },
    ],
    components: {
      securitySchemes: {
        [OPENAPI_SECURITY_SCHEME]: {
          type: 'apiKey',
          in: 'cookie',
          name: SESSION_COOKIE_NAME,
          description: `JWT de sessão emitido no login, transportado no Cookie HttpOnly \`${SESSION_COOKIE_NAME}\`.`,
        },
      },
    },
  };
}

export const openApiDocument = buildOpenApiDocument();
