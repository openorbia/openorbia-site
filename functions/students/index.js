// Cloudflare Pages Function: GET /students/, free AI tools for students (see lib/students.js)

import { studentsResponse } from '../../lib/students.js';

export const onRequestGet = () => studentsResponse();
export const onRequestHead = () => studentsResponse();
