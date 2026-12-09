import { api } from './client';

// 创建与更新共用同一条 multipart 提交路径，只有方法与地址不同
const submitTeamForm = async (method: 'post' | 'patch', url: string, teamData: FormData) => {
  const response = await api.request({ method, url, data: teamData });
  return response.data;
};

export const teamsAPI = {
  getTeam: async (teamId: number) => {
    const response = await api.get(`/api/v2/team/${teamId}/`);
    return response.data;
  },

  getTeamByRuleset: async (teamId: number, ruleset: string) => {
    const response = await api.get(`/api/v2/team/${teamId}/${ruleset}`);
    return response.data;
  },

  createTeam: async (teamData: FormData) => submitTeamForm('post', '/api/private/team', teamData),

  updateTeam: async (teamId: number, teamData: FormData) =>
    submitTeamForm('patch', `/api/private/team/${teamId}`, teamData),

  deleteTeam: async (teamId: number) => {
    const response = await api.delete(`/api/private/team/${teamId}`);
    return response.data;
  },

  requestJoinTeam: async (teamId: number) => {
    const response = await api.post(`/api/private/team/${teamId}/request`);
    return response.data;
  },

  acceptJoinRequest: async (teamId: number, userId: number) => {
    const response = await api.post(`/api/private/team/${teamId}/${userId}/request`);
    return response.data;
  },

  rejectJoinRequest: async (teamId: number, userId: number) => {
    const response = await api.delete(`/api/private/team/${teamId}/${userId}/request`);
    return response.data;
  },

  removeMember: async (teamId: number, userId: number) => {
    const response = await api.delete(`/api/private/team/${teamId}/${userId}`);
    return response.data;
  },
};
