// GET /api/boosts: the tools in the homepage spotlight right now (lib/boost.js). Empty unless BOOST_ENABLED is "1".
import { handleBoosts } from '../../lib/boost.js';

export const onRequestGet = ctx => handleBoosts({ env: ctx.env });
