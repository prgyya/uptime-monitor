
const request = require('supertest');
const mongoose = require('mongoose');
const os = require('os');
const app = require('../src/app');
const User = require('../src/models/User');
const Service = require('../src/models/Service');

beforeAll(async () => {
  await mongoose.connect(process.env.MONGO_URI, {
    serverSelectionTimeoutMS: 5000,
    runtimeAdapters: { os },
  });

  await User.init();
});

afterEach(async () => {
  await Service.deleteMany({});
  await User.deleteMany({});
});

afterAll(async () => {
  await mongoose.connection.close();
});

describe('Service API', () => {
  let token;

  const testService = {
    name: 'Google',
    url: 'https://www.google.com',
    intervalMinutes: 5,
  };

  // Register a user and get an authentication token
  const createUserAndGetToken = async (email = 'service@example.com') => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Service Tester',
        email,
        password: 'password123',
      });

    return response.body.token;
  };

  beforeEach(async () => {
    token = await createUserAndGetToken();
  });

  test('should create a service with correct default values', async () => {
    const response = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${token}`)
      .send(testService);

    expect(response.statusCode).toBe(201);
    expect(response.body.service.name).toBe('Google');
    expect(response.body.service.intervalMinutes).toBe(5);
    expect(response.body.service.isActive).toBe(true);
    expect(response.body.service.lastStatus).toBe('unknown');
  });

  test('should list services belonging to the logged-in user', async () => {
    await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${token}`)
      .send(testService);

    const response = await request(app)
      .get('/api/services')
      .set('Authorization', `Bearer ${token}`);

    expect(response.statusCode).toBe(200);
    expect(response.body.services).toHaveLength(1);
    expect(response.body.services[0].name).toBe('Google');
  });

  test('should update a service', async () => {
    const created = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${token}`)
      .send(testService);

    const serviceId = created.body.service._id;

    const response = await request(app)
      .put(`/api/services/${serviceId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Google Search',
        url: 'https://www.google.com',
        intervalMinutes: 10,
      });

    expect(response.statusCode).toBe(200);
    expect(response.body.service.name).toBe('Google Search');
    expect(response.body.service.intervalMinutes).toBe(10);
  });

  test('should pause and resume a service', async () => {
    const created = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${token}`)
      .send(testService);

    const serviceId = created.body.service._id;

    const paused = await request(app)
      .patch(`/api/services/${serviceId}/toggle`)
      .set('Authorization', `Bearer ${token}`);

    expect(paused.statusCode).toBe(200);
    expect(paused.body.service.isActive).toBe(false);

    const resumed = await request(app)
      .patch(`/api/services/${serviceId}/toggle`)
      .set('Authorization', `Bearer ${token}`);

    expect(resumed.body.service.isActive).toBe(true);
  });

  test('should not allow a user to access another user service', async () => {
    const created = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${token}`)
      .send(testService);

    const otherToken = await createUserAndGetToken('another@example.com');

    const response = await request(app)
      .get(`/api/services/${created.body.service._id}`)
      .set('Authorization', `Bearer ${otherToken}`);

    expect(response.statusCode).toBe(404);
    expect(response.body.message).toBe('Service not found');
  });

  test('should delete a service', async () => {
    const created = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${token}`)
      .send(testService);

    const serviceId = created.body.service._id;

    const deleted = await request(app)
      .delete(`/api/services/${serviceId}`)
      .set('Authorization', `Bearer ${token}`);

    expect(deleted.statusCode).toBe(200);
    expect(deleted.body.message).toBe('Service deleted');

    const checkAgain = await request(app)
      .get(`/api/services/${serviceId}`)
      .set('Authorization', `Bearer ${token}`);

    expect(checkAgain.statusCode).toBe(404);
  });

  test('should return check history for a service', async () => {
    const created = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${token}`)
      .send(testService);

    const serviceId = created.body.service._id;

    const response = await request(app)
      .get(`/api/services/${serviceId}/checks`)
      .set('Authorization', `Bearer ${token}`);

    expect(response.statusCode).toBe(200);
    expect(response.body.checks).toBeInstanceOf(Array);
    expect(response.body.total).toBe(0);
  });

  test('should return statistics for a service with no checks', async () => {
    const created = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${token}`)
      .send(testService);

    const serviceId = created.body.service._id;

    const response = await request(app)
      .get(`/api/services/${serviceId}/stats`)
      .set('Authorization', `Bearer ${token}`);

    expect(response.statusCode).toBe(200);
    expect(response.body.totalChecks).toBe(0);
    expect(response.body.uptimePercent).toBeNull();
    expect(response.body.avgResponseTime).toBeNull();
  });

  test('should reject a service with an empty name', async () => {
    const response = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: '',
        url: 'https://www.google.com',
        intervalMinutes: 5,
      });

    expect(response.statusCode).toBe(400);
    expect(response.body.message).toBe('Validation failed');
  });

  test('should reject an invalid URL', async () => {
    const response = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Invalid Website',
        url: 'not-a-valid-url',
        intervalMinutes: 5,
      });

    expect(response.statusCode).toBe(400);
    expect(response.body.message).toBe('Validation failed');
  });

  test('should reject an unsupported monitoring interval', async () => {
    const response = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Test Website',
        url: 'https://www.google.com',
        intervalMinutes: 3,
      });

    expect(response.statusCode).toBe(400);
    expect(response.body.message).toBe('Validation failed');
  });


});
