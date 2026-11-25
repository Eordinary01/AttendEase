/**
 * AttendEase High-Performance Cursor-Based Pagination Utility
 * Eliminates OFFSET-based performance degradation on large collections.
 */

function encodeCursor(data) {
  if (!data) return null;
  return Buffer.from(JSON.stringify(data), 'utf8').toString('base64url');
}

function decodeCursor(cursorStr) {
  if (!cursorStr || typeof cursorStr !== 'string') return null;
  try {
    const raw = Buffer.from(cursorStr, 'base64url').toString('utf8');
    return JSON.parse(raw);
  } catch (err) {
    return null;
  }
}

/**
 * Execute cursor-paginated query on any Mongoose model.
 * @param {import('mongoose').Model} model 
 * @param {Object} query - Base Mongoose query filter
 * @param {Object} options
 * @param {string} [options.cursor] - Base64 encoded cursor from previous page
 * @param {number} [options.limit=50] - Number of documents per page (max 100)
 * @param {string} [options.sortField='_id'] - Field to sort by
 * @param {number} [options.sortOrder=1] - 1 for ascending, -1 for descending
 * @param {string|Object} [options.select] - Fields projection
 * @param {string|Object|Array} [options.populate] - Mongoose population spec
 * @returns {Promise<{items: Array, pageInfo: {limit: number, hasNextPage: boolean, nextCursor: string|null, count: number}}>}
 */
async function paginateWithCursor(model, query = {}, options = {}) {
  const limit = Math.min(Math.max(parseInt(options.limit, 10) || 50, 1), 100);
  const sortField = options.sortField || '_id';
  const sortOrder = options.sortOrder === -1 ? -1 : 1;
  const cursorPayload = decodeCursor(options.cursor);

  const effectiveQuery = { ...query };

  if (cursorPayload && cursorPayload.id) {
    if (sortField === '_id') {
      const op = sortOrder === 1 ? '$gt' : '$lt';
      effectiveQuery._id = { ...effectiveQuery._id, [op]: cursorPayload.id };
    } else if (cursorPayload.val !== undefined) {
      const cmpOp = sortOrder === 1 ? '$gt' : '$lt';
      // Handle compound comparison (sortField, _id)
      effectiveQuery.$or = [
        { [sortField]: { [cmpOp]: cursorPayload.val } },
        { [sortField]: cursorPayload.val, _id: { [cmpOp]: cursorPayload.id } }
      ];
    }
  }

  const sortSpec = {};
  sortSpec[sortField] = sortOrder;
  if (sortField !== '_id') {
    sortSpec._id = sortOrder;
  }

  let dbQuery = model.find(effectiveQuery)
    .sort(sortSpec)
    .limit(limit + 1)
    .lean();

  if (options.select) {
    dbQuery = dbQuery.select(options.select);
  }
  if (options.populate) {
    dbQuery = dbQuery.populate(options.populate);
  }

  const docs = await dbQuery.exec();
  const hasNextPage = docs.length > limit;
  const items = hasNextPage ? docs.slice(0, limit) : docs;

  let nextCursor = null;
  if (hasNextPage && items.length > 0) {
    const lastDoc = items[items.length - 1];
    nextCursor = encodeCursor({
      id: lastDoc._id.toString(),
      val: sortField !== '_id' ? lastDoc[sortField] : undefined
    });
  }

  return {
    items,
    pageInfo: {
      limit,
      hasNextPage,
      nextCursor,
      count: items.length
    }
  };
}

module.exports = {
  encodeCursor,
  decodeCursor,
  paginateWithCursor
};
