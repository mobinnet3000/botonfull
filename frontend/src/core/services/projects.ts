import { listResource, getResource, createResource, updateResource, patchResource, removeResource } from './core';
import { apiRequest } from '../api/client';
import type {
  Project, ProjectSettings, ProjectMember, MembershipRequest, CandidateUser, AccountingData,
} from '../types';

const projects = '/projects/';

export const projectApi = {
  list: listResource<Project>(projects),
  get: getResource<Project>(projects),
  create: createResource<Project, Partial<Project>>(projects),
  update: updateResource<Project>(projects),
  patch: patchResource<Project>(projects),
  remove: removeResource(projects),
  updateSettings: (id: number, payload: Partial<ProjectSettings>) =>
    apiRequest<ProjectSettings>({ method: 'PATCH', url: `${projects}${id}/settings/`, data: payload }),
  accounting: (id: number) =>
    apiRequest<AccountingData>({ method: 'GET', url: `${projects}${id}/accounting/` }),
  members: (id: number) =>
    apiRequest<ProjectMember[]>({ method: 'GET', url: `${projects}${id}/members/` }),
  addMember: (id: number, payload: { user: number; role: string }) =>
    apiRequest<ProjectMember>({ method: 'POST', url: `${projects}${id}/members/`, data: payload }),
  removeMember: (id: number, memberId: number) =>
    apiRequest<unknown>({ method: 'DELETE', url: `${projects}${id}/members/${memberId}/` }),
  candidates: (id: number, q = '') =>
    apiRequest<CandidateUser[]>({ method: 'GET', url: `${projects}${id}/candidates/`, params: { q } }),
  requests: (id: number) =>
    apiRequest<MembershipRequest[]>({ method: 'GET', url: `${projects}${id}/requests/` }),
  sendRequest: (id: number, payload: { user: number; role: string }) =>
    apiRequest<MembershipRequest>({ method: 'POST', url: `${projects}${id}/requests/`, data: payload }),
};
