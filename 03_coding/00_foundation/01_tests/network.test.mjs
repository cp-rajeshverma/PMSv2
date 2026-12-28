import assert from 'node:assert/strict';
import { test } from 'node:test';
import { networkOf } from '../02_code/packages/network.mjs';

const WEB = '10.0.0.5';

test('without a web server in front, only the connection counts and not what a request says', () => {
  assert.equal(networkOf({ remote: '192.0.2.7', forwarded: '203.0.113.9' }), '192.0.2.7');
  assert.equal(networkOf({ remote: '192.0.2.7', forwarded: '203.0.113.9', webServer: WEB }), '192.0.2.7');
});

test('the web server names the browser in the last place, because the places before come from the browser', () => {
  const from = (forwarded, remote = WEB) => networkOf({ remote, forwarded, webServer: WEB });
  assert.equal(from('203.0.113.9'), '203.0.113.9');
  assert.equal(from('198.51.100.1, 203.0.113.9'), '203.0.113.9');
  assert.equal(from('203.0.113.9:51234'), '203.0.113.9');
  assert.equal(from('203.0.113.9', '::ffff:10.0.0.5'), '203.0.113.9');
  assert.equal(from('[2001:db8:1:2:3:4:5:6]:51234'), '2001:db8:1');
  for (const wrong of ['', 'unknown', '203.0.113.9, ', '999.1.1.1']) assert.equal(from(wrong), WEB, wrong);
  assert.equal(networkOf({ remote: WEB, webServer: WEB }), WEB);
});

test('addresses of one IPv6 network count together, in every way of writing them', () => {
  const of = (remote) => networkOf({ remote });
  assert.equal(of('2001:DB8:0001:2:3:4:5:6'), '2001:db8:1');
  assert.equal(of('2001:db8:1:2::99'), '2001:db8:1');
  assert.equal(of('2001:db8:1:3::99'), '2001:db8:1');
  assert.equal(of('2001:db8:2:2::99'), '2001:db8:2');
  assert.equal(of('2001:db8::1'), '2001:db8:0');
  assert.equal(of('fe80::1%eth0'), 'fe80:0:0');
  assert.equal(of('::1'), '0:0:0');
  assert.equal(of('::ffff:192.0.2.7'), '192.0.2.7');
  assert.equal(of(undefined), 'unknown');
  assert.equal(networkOf({ remote: '0:0:0:0:0:0:0:1', forwarded: '192.0.2.7', webServer: '::1' }), '192.0.2.7');
});
