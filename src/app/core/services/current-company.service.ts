/**
 * Mantido por uma release para não quebrar código e specs em andamento: a memória da última empresa agora é o
 * contexto de trabalho (empresa + período). Use `WorkContextService`.
 */
export { WorkContextService as CurrentCompanyService } from './work-context.service';
