import axios from 'axios'
import { auth } from '@/api/auth'
import { API_BASE_URL } from '@/lib/api-config'

const service = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
})

service.interceptors.request.use(
  async (config) => {
    const { data } = await auth.getSession()
    const accessToken = data?.session?.access_token
    if (accessToken) {
      config.headers.Authorization = `Bearer ${accessToken}`
    }
    return config
  },
  (error) => {
    return Promise.reject(error)
  },
)

service.interceptors.response.use(
  (response) => {
    const res = response.data
    if (res.code !== 200) {
      return Promise.reject(new Error(res.msg || res.message || 'Error'))
    }
    return res.data
  },
  (error) => {
    return Promise.reject(error)
  },
)

export default service
