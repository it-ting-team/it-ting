package com.itting.generation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;

import com.itting.support.FakeMattermost;
import com.itting.support.Mailpit;
import com.itting.support.Members;
import com.itting.support.OnboardingSteps;
import com.itting.support.SignupSteps;
import com.itting.support.TestUsers;
import com.itting.support.TestcontainersConfiguration;
import com.jayway.jsonpath.JsonPath;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

/**
 * 관리자의 기수 · 웹후크 관리({@code /api/v1/admin/generations}).
 * 테스트 DB에는 15 ~ 21이 켜진 채로 있다({@link TestcontainersConfiguration#generationSeeder}). 새 기수는 30번대를 쓴다.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@Transactional
class GenerationAdminApiTests {

	static final String ADMIN = "/api/v1/admin/generations";

	@Autowired
	MockMvc mockMvc;

	@Autowired
	TestUsers testUsers;

	@Autowired
	OnboardingSteps onboardingSteps;

	@Autowired
	JdbcTemplate jdbcTemplate;

	@Autowired
	FakeMattermost fakeMattermost;

	@Autowired
	Mailpit mailpit;

	/** 테스트 트랜잭션 안에서 API가 바꾼 값을 SQL로 읽기 전에 DB로 내보낸다. */
	@PersistenceContext
	EntityManager entityManager;

	Members members;

	Cookie admin;

	long adminId;

	@BeforeEach
	void setUp() throws Exception {
		fakeMattermost.clear();
		members = new Members(mockMvc, testUsers, onboardingSteps, jdbcTemplate);
		String email = newEmail();
		adminId = members.onboard(email, "관리자두더지").userId();
		testUsers.makeAdmin(adminId);
		admin = members.login(email);
	}

	@Test
	void 관리자가_아니면_403_FORBIDDEN이고_로그인하지_않았으면_401이다() throws Exception {
		Cookie user = members.onboard(newEmail(), "일반두더지").session();

		mockMvc.perform(get(ADMIN).cookie(user))
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.error.code").value("FORBIDDEN"));
		mockMvc.perform(post(ADMIN + "/15/webhooks").cookie(user).contentType(MediaType.APPLICATION_JSON)
						.content(webhookBody("https://mm.example.com/hooks/aaaa1111", "메모")))
				.andExpect(status().isForbidden());
		mockMvc.perform(get(ADMIN))
				.andExpect(status().isUnauthorized())
				.andExpect(jsonPath("$.error.code").value("UNAUTHENTICATED"));
		assertThat(webhookCount(15)).isEqualTo(2);
	}

	@Test
	void 역할을_바꾸기_전에_로그인한_세션은_관리자가_아니다() throws Exception {
		String email = newEmail();
		Members.Member member = members.onboard(email, "예비관리자");
		testUsers.makeAdmin(member.userId());

		mockMvc.perform(get(ADMIN).cookie(member.session())).andExpect(status().isForbidden());
		mockMvc.perform(get(ADMIN).cookie(members.login(email))).andExpect(status().isOk());
	}

	@Test
	void 목록은_기수를_큰_것부터_주고_웹후크_주소는_끝_4글자만_준다() throws Exception {
		String response = mockMvc.perform(get(ADMIN).cookie(admin))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.items[0].generation").value(21))
				.andExpect(jsonPath("$.data.items[0].isVerificationEnabled").value(true))
				.andExpect(jsonPath("$.data.items[0].webhooks").isEmpty())
				.andExpect(jsonPath("$.data.items[6].generation").value(15))
				.andExpect(jsonPath("$.data.items[6].webhooks.length()").value(2))
				.andExpect(jsonPath("$.data.items[6].webhooks[0].urlTail").value("-15a"))
				.andExpect(jsonPath("$.data.items[6].webhooks[0].memo").value("테스트"))
				.andExpect(jsonPath("$.data.items[6].webhooks[0].id").isNumber())
				.andExpect(jsonPath("$.data.items[6].webhooks[0].createdAt").isString())
				.andReturn().getResponse().getContentAsString();

		assertThat(response).doesNotContain("/hooks/").doesNotContain("127.0.0.1");
	}

	@Test
	void 기수를_더하면_201이고_꺼진_상태로_생긴다() throws Exception {
		mockMvc.perform(post(ADMIN).cookie(admin).contentType(MediaType.APPLICATION_JSON)
						.content("{ \"generation\": 30 }"))
				.andExpect(status().isCreated())
				.andExpect(content().json("""
						{
						  "success": true,
						  "data": { "generation": 30, "isVerificationEnabled": false, "webhooks": [] },
						  "error": null
						}
						"""));

		mockMvc.perform(get("/api/v1/generations"))
				.andExpect(jsonPath("$.data.items[0].generation").value(30))
				.andExpect(jsonPath("$.data.items[0].canVerify").value(false));
	}

	@Test
	void 이미_있는_기수는_409이고_범위_밖의_기수는_400이다() throws Exception {
		mockMvc.perform(post(ADMIN).cookie(admin).contentType(MediaType.APPLICATION_JSON)
						.content("{ \"generation\": 15 }"))
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error.code").value("GENERATION_DUPLICATED"));
		for (String body : new String[] { "{ \"generation\": 0 }", "{ \"generation\": 100 }", "{}" }) {
			mockMvc.perform(post(ADMIN).cookie(admin).contentType(MediaType.APPLICATION_JSON).content(body))
					.andExpect(status().isBadRequest())
					.andExpect(jsonPath("$.error.code").value("INVALID_INPUT"))
					.andExpect(jsonPath("$.error.fields[0].field").value("generation"));
		}
	}

	@Test
	void 웹후크를_등록하면_201이고_주소는_끝_4글자만_돌려준다() throws Exception {
		createGeneration(30);

		String response = addWebhook(30, " https://mm.example.com/hooks/abcd1234wxyz ", " 준환 계정 ")
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.data.id").isNumber())
				.andExpect(jsonPath("$.data.memo").value("준환 계정"))
				.andExpect(jsonPath("$.data.urlTail").value("wxyz"))
				.andExpect(jsonPath("$.data.createdAt").isString())
				.andReturn().getResponse().getContentAsString();

		assertThat(response).doesNotContain("mm.example.com");
		assertThat(jdbcTemplate.queryForObject("""
				SELECT w.url FROM mattermost_webhook w JOIN generation g ON g.id = w.generation_id WHERE g.number = 30
				""", String.class)).isEqualTo("https://mm.example.com/hooks/abcd1234wxyz");
	}

	@Test
	void 웹후크_등록의_실패_경우() throws Exception {
		createGeneration(30);
		addWebhook(30, "https://mm.example.com/hooks/aaaa1111", "하나").andExpect(status().isCreated());

		addWebhook(30, "https://mm.example.com/hooks/aaaa1111", "같은 주소")
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error.code").value("MATTERMOST_WEBHOOK_DUPLICATED"));
		addWebhook(30, "http://mm.example.com/hooks/bbbb2222", "http")
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error.code").value("INVALID_INPUT"))
				.andExpect(jsonPath("$.error.fields[0].field").value("url"));
		addWebhook(30, "https://mm.example.com/hooks/" + "a".repeat(480), "긴 주소")
				.andExpect(status().isBadRequest());
		addWebhook(30, "https://mm.example.com/hooks/cccc3333", "")
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error.fields[0].field").value("memo"));
		addWebhook(30, "https://mm.example.com/hooks/cccc3333", "가".repeat(21))
				.andExpect(status().isBadRequest());
		addWebhook(31, "https://mm.example.com/hooks/cccc3333", "없는 기수")
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.error.code").value("GENERATION_NOT_FOUND"));
		assertThat(webhookCount(30)).isEqualTo(1);
	}

	@Test
	void 웹후크가_있는_기수는_켤_수_있고_다시_켜도_성공이다() throws Exception {
		createGeneration(30);
		addWebhook(30, "https://mm.example.com/hooks/aaaa1111", "하나").andExpect(status().isCreated());

		mockMvc.perform(put(ADMIN + "/30/verification").cookie(admin))
				.andExpect(status().isOk())
				.andExpect(content().json("{ \"success\": true, \"data\": null, \"error\": null }"));
		mockMvc.perform(put(ADMIN + "/30/verification").cookie(admin)).andExpect(status().isOk());

		mockMvc.perform(get("/api/v1/generations"))
				.andExpect(jsonPath("$.data.items[0].generation").value(30))
				.andExpect(jsonPath("$.data.items[0].canVerify").value(true));
	}

	@Test
	void 웹후크가_없는_기수는_켤_수_없고_없는_기수는_404다() throws Exception {
		createGeneration(30);

		mockMvc.perform(put(ADMIN + "/30/verification").cookie(admin))
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error.code").value("GENERATION_WEBHOOK_REQUIRED"));
		mockMvc.perform(put(ADMIN + "/31/verification").cookie(admin))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.error.code").value("GENERATION_NOT_FOUND"));
		mockMvc.perform(delete(ADMIN + "/31/verification").cookie(admin))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.error.code").value("GENERATION_NOT_FOUND"));
		mockMvc.perform(put(ADMIN + "/abc/verification").cookie(admin)).andExpect(status().isBadRequest());
		assertThat(isEnabled(30)).isFalse();
	}

	@Test
	void 끄면_그_기수로는_코드를_받을_수_없고_다시_켜면_받는다() throws Exception {
		SignupSteps signup = new SignupSteps(mockMvc, mailpit, fakeMattermost);
		Cookie signupCookie = signup.verifyEmail(newEmail());

		mockMvc.perform(delete(ADMIN + "/16/verification").cookie(admin)).andExpect(status().isOk());
		mockMvc.perform(delete(ADMIN + "/16/verification").cookie(admin)).andExpect(status().isOk());

		signup.sendSsafyCode(signupCookie, 16, "mole." + shortId())
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error.code").value("INVALID_INPUT"))
				.andExpect(jsonPath("$.error.fields[0].field").value("generation"));
		assertThat(fakeMattermost.received()).isEmpty();

		mockMvc.perform(put(ADMIN + "/16/verification").cookie(admin)).andExpect(status().isOk());
		signup.sendSsafyCode(signupCookie, 16, "mole." + shortId()).andExpect(status().isCreated());
		assertThat(fakeMattermost.receivedBy("ok-16")).hasSize(1);
	}

	@Test
	void 웹후크를_지우면_그_웹후크로는_보내지_않는다() throws Exception {
		long firstId = webhookIds(15)[0];

		mockMvc.perform(delete(ADMIN + "/15/webhooks/" + firstId).cookie(admin))
				.andExpect(status().isOk())
				.andExpect(content().json("{ \"success\": true, \"data\": null, \"error\": null }"));

		SignupSteps signup = new SignupSteps(mockMvc, mailpit, fakeMattermost);
		signup.sendSsafyCode(signup.verifyEmail(newEmail()), 15, "mole." + shortId()).andExpect(status().isCreated());
		signup.sendSsafyCode(signup.verifyEmail(newEmail()), 15, "mole." + shortId()).andExpect(status().isCreated());
		assertThat(fakeMattermost.receivedBy("ok-15a")).isEmpty();
		assertThat(fakeMattermost.receivedBy("ok-15b")).hasSize(2);
	}

	@Test
	void 켜진_기수의_마지막_웹후크는_지울_수_없고_끄면_지울_수_있다() throws Exception {
		long onlyId = webhookIds(16)[0];

		mockMvc.perform(delete(ADMIN + "/16/webhooks/" + onlyId).cookie(admin))
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error.code").value("GENERATION_WEBHOOK_REQUIRED"));
		assertThat(webhookCount(16)).isEqualTo(1);

		mockMvc.perform(delete(ADMIN + "/16/verification").cookie(admin)).andExpect(status().isOk());
		mockMvc.perform(delete(ADMIN + "/16/webhooks/" + onlyId).cookie(admin)).andExpect(status().isOk());
		assertThat(webhookCount(16)).isZero();
	}

	@Test
	void 다른_기수의_웹후크나_없는_웹후크는_404다() throws Exception {
		long idOf16 = webhookIds(16)[0];

		mockMvc.perform(delete(ADMIN + "/15/webhooks/" + idOf16).cookie(admin))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.error.code").value("MATTERMOST_WEBHOOK_NOT_FOUND"));
		mockMvc.perform(delete(ADMIN + "/15/webhooks/999999").cookie(admin))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.error.code").value("MATTERMOST_WEBHOOK_NOT_FOUND"));
		mockMvc.perform(post(ADMIN + "/15/webhooks/" + idOf16 + "/test-messages").cookie(admin))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.error.code").value("MATTERMOST_WEBHOOK_NOT_FOUND"));
		mockMvc.perform(post(ADMIN + "/31/webhooks/" + idOf16 + "/test-messages").cookie(admin))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.error.code").value("GENERATION_NOT_FOUND"));
		assertThat(webhookCount(16)).isEqualTo(1);
	}

	@Test
	void 시험_발송은_그_웹후크로_관리자_자신에게_보낸다() throws Exception {
		testUsers.setMattermostId(adminId, "admin.mole");
		long id = webhookIds(15)[1];

		mockMvc.perform(post(ADMIN + "/15/webhooks/" + id + "/test-messages").cookie(admin))
				.andExpect(status().isOk())
				.andExpect(content().json("{ \"success\": true, \"data\": null, \"error\": null }"));

		assertThat(fakeMattermost.received()).singleElement().satisfies(message -> {
			assertThat(message.hook()).isEqualTo("ok-15b");
			assertThat(message.body())
					.contains("\"channel\":\"@admin.mole\"")
					.contains("[디굴디굴] 15기 웹후크(테스트) 시험 메시지입니다.");
		});
	}

	@Test
	void 시험_발송은_400과_500과_연결_오류를_모두_503으로_알린다() throws Exception {
		long bad = webhookIds(18)[0];
		long down = webhookIds(17)[0];
		long refused = webhookIds(20)[1];

		for (String path : new String[] { "/18/webhooks/" + bad, "/17/webhooks/" + down, "/20/webhooks/" + refused }) {
			mockMvc.perform(post(ADMIN + path + "/test-messages").cookie(admin))
					.andExpect(status().isServiceUnavailable())
					.andExpect(jsonPath("$.error.code").value("VERIFICATION_SEND_FAILED"));
		}
		assertThat(fakeMattermost.receivedBy("ok-18")).isEmpty();
		assertThat(fakeMattermost.receivedBy("ok-17")).isEmpty();
	}

	private void createGeneration(int number) throws Exception {
		mockMvc.perform(post(ADMIN).cookie(admin).contentType(MediaType.APPLICATION_JSON)
						.content("{ \"generation\": %d }".formatted(number)))
				.andExpect(status().isCreated());
	}

	private ResultActions addWebhook(int number, String url, String memo) throws Exception {
		return mockMvc.perform(post(ADMIN + "/" + number + "/webhooks").cookie(admin)
				.contentType(MediaType.APPLICATION_JSON)
				.content(webhookBody(url, memo)));
	}

	private static String webhookBody(String url, String memo) {
		return "{ \"url\": \"%s\", \"memo\": \"%s\" }".formatted(url, memo);
	}

	/** 그 기수의 웹후크 id를 등록한 순서대로. 관리자 목록 API로 읽는다. */
	private long[] webhookIds(int number) throws Exception {
		String response = mockMvc.perform(get(ADMIN).cookie(admin))
				.andExpect(status().isOk())
				.andReturn().getResponse().getContentAsString();
		java.util.List<Number> ids = JsonPath.read(response,
				"$.data.items[?(@.generation == " + number + ")].webhooks[*].id");
		return ids.stream().mapToLong(Number::longValue).toArray();
	}

	private int webhookCount(int number) {
		entityManager.flush();
		return jdbcTemplate.queryForObject("""
				SELECT COUNT(*) FROM mattermost_webhook w JOIN generation g ON g.id = w.generation_id
				WHERE g.number = ?
				""", Integer.class, number);
	}

	private boolean isEnabled(int number) {
		entityManager.flush();
		return jdbcTemplate.queryForObject(
				"SELECT verification_enabled_at IS NOT NULL FROM generation WHERE number = ?", Boolean.class, number);
	}

	private static String newEmail() {
		return "admin-" + UUID.randomUUID() + "@example.com";
	}

	private static String shortId() {
		return UUID.randomUUID().toString().substring(0, 8);
	}

}
