import { accessHandlers } from '../../packages/server/routes.mjs';
import contract from './contract.json' with { type: 'json' };

/** The routes of user access in RAM. access: its service. */
export const accessApi = (access) => ({ contract, handlers: accessHandlers(access) });
