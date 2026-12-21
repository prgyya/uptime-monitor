
jest.mock('axios');

const axios = require('axios');
const { checkUrl } = require('../src/jobs/checker');

describe('URL security checks', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('should reject localhost URLs', async () => {
    const result = await checkUrl('http://localhost');

    expect(result.isUp).toBe(false);
    expect(result.error).toMatch(/Local addresses are not allowed/);
    expect(axios.get).not.toHaveBeenCalled();
  });

  test('should reject private IPv4 addresses', async () => {
    const result = await checkUrl('http://127.0.0.1');

    expect(result.isUp).toBe(false);
    expect(result.error).toMatch(/Private or reserved IP addresses/);
    expect(axios.get).not.toHaveBeenCalled();
  });

  test('should reject private IPv6 addresses', async () => {
    const result = await checkUrl('http://[::1]');

    expect(result.isUp).toBe(false);
    expect(result.error).toMatch(/Private or reserved IP addresses/);
    expect(axios.get).not.toHaveBeenCalled();
  });

  test('should allow a public IP address', async () => {
    axios.get.mockResolvedValue({ status: 200 });

    const result = await checkUrl('http://8.8.8.8');

    expect(result.isUp).toBe(true);
    expect(result.statusCode).toBe(200);
    expect(axios.get).toHaveBeenCalledTimes(1);
  });
});
