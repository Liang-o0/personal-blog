---
title: GET 参数绑定与动态查询lambdaQuery()
description: MyBatis-Plus_lambdaQuery()
publishDate: 2026-06-28
tags:
  - lambdaQuery()
  - list()
  - Spring Boot
---

# Spring Boot + MyBatis-Plus：GET 参数绑定与动态查询lambdaQuery()

> 本文整理自己在本次学习中遇到的两个问题：GET 请求如何接收查询参数，以及
> MyBatis-Plus 动态查询lambdaQuery()及list()注意问题。建议按章节顺序阅读。

## 学习路线

1.  先分清 HTTP 请求参数放在哪里：URL 还是请求体。
2.  理解 Spring MVC 如何把请求参数绑定到 Java 方法参数或对象。
3.  掌握 `@RequestParam`、对象参数和 `@RequestBody` 的使用场景。
4.  理解 MyBatis-Plus 条件构造器的链式查询。
5.  找出重复 SQL 的原因，学会正确接收和使用查询结果。
6.  通过完整示例和检查清单巩固知识。

------------------------------------------------------------------------

## 一、先理解 HTTP 请求中的两种数据位置

客户端向后端发送请求时，数据可以通过不同方式传递。初学阶段最需要区分的是：

-   **URL 查询参数（Query Parameters）**：位于 URL 的 `?`
    后面，多个参数用 `&` 连接。
-   **请求体（Request Body）**：位于 HTTP 请求报文的请求体中，常见格式是
    JSON。

例如：

``` http
GET /users/list?name=张三&age=20&status=1
```

这里的 `name`、`age`、`status` 都是 URL 查询参数，不是 Body。

而下面是通过请求体传递 JSON：

``` http
POST /users/list
Content-Type: application/json

{
  "name": "张三",
  "age": 20,
  "status": 1
}
```

### 关键结论

**GET 并不意味着参数只能用某一种 Java
类型接收；关键是请求数据实际放在哪里，以及 Controller
使用什么方式绑定。**

通常的 REST 接口设计中：

-   查询：常用 `GET`，条件放在 URL 查询参数中。
-   新增：常用 `POST`，复杂数据通常放在 JSON 请求体中。
-   修改：常用 `PUT` 或 `PATCH`，修改数据通常放在 JSON 请求体中。
-   删除：常用 `DELETE`，资源标识常放在路径或查询参数中。

这是常见约定，不代表 HTTP 协议绝对禁止其他组合。

## 二、GET 请求可以直接用 Java 对象接收吗？

可以。Spring MVC 能够把 URL 查询参数绑定到一个 JavaBean
对象中，通常不需要写 `@RequestBody`。

### 1. 定义查询对象

``` java
@Data
public class UserQuery {
    private String name;
    private Integer age;
    private Integer status;
}
```

### 2. Controller 接收对象

``` java
@GetMapping("/list")
public List<UserVO> queryUsers(UserQuery query) {
    return userService.queryUsers(query);
}
```

### 3. 前端发送请求

``` http
GET /users/list?name=张三&age=20&status=1
```

Spring MVC
会根据参数名，把查询参数绑定到对象的同名属性中。可以把它理解为框架帮你完成了类似下面的赋值：

``` java
UserQuery query = new UserQuery();
query.setName("张三");
query.setAge(20);
query.setStatus(1);
```

这属于 **Spring MVC 数据绑定（Data Binding）**。

> 注意：对象属性名需要与请求参数名对应；参数类型也需要能够转换。例如字符串
> `"20"` 可以转换为
> `Integer`，但传入无法转换的内容可能导致参数绑定失败。

### 4. 参数少时，也可以使用 `@RequestParam`

``` java
@GetMapping("/list")
public List<UserVO> queryUsers(
        @RequestParam String name,
        @RequestParam Integer age) {
    // ...
}
```

`@RequestParam` 用于绑定 URL
查询参数或表单参数。参数是必填还是可选，可以通过
`required`、`defaultValue` 等属性控制。

例如：

``` java
@GetMapping("/list")
public List<UserVO> queryUsers(
        @RequestParam(required = false) String name,
        @RequestParam(required = false) Integer age) {
    // ...
}
```

如果参数很多，通常可以封装成 `UserQuery`，让 Controller 方法更简洁。

## 三、`@RequestBody` 到底做什么？

`@RequestBody` 的作用是：**读取 HTTP 请求体，并将请求体内容转换为 Java
对象。**

例如：

``` java
@PostMapping("/list")
public List<UserVO> queryUsers(@RequestBody UserQuery query) {
    return userService.queryUsers(query);
}
```

客户端发送：

``` http
POST /users/list
Content-Type: application/json

{
  "name": "张三",
  "age": 20,
  "status": 1
}
```

Spring MVC 通常会使用 `HttpMessageConverter` 读取请求体；在 Spring Boot
常见配置中，JSON 转换通常由 Jackson 完成。

### 三种写法对比

  --------------------------------------------------------------------------------
  Controller 参数写法           主要数据来源            典型用途
  ----------------------------- ----------------------- --------------------------
  `String name`                 通常由请求参数绑定      简单查询参数

  `@RequestParam String name`   URL 查询参数或表单参数  明确指定单个请求参数

  `UserQuery query`             请求参数绑定到对象      多个查询条件

  `@RequestBody UserDTO dto`    HTTP 请求体             JSON
                                                        新增、修改或复杂请求数据
  --------------------------------------------------------------------------------

### 一个容易犯的错误

下面的代码：

``` java
@GetMapping("/list")
public List<UserVO> queryUsers(@RequestBody UserQuery query) {
    // ...
}
```

并不是"用对象接收 GET 查询参数"的常规写法。`@RequestBody`
读取的是请求体，而不是 URL 中 `?name=...` 这类查询参数。

如果前端把参数放在 URL 中，就应该使用普通对象参数或 `@RequestParam`
接收。

------------------------------------------------------------------------

## 四、MyBatis-Plus：理解 `lambdaQuery()` 动态查询

本次 Service 方法使用了 MyBatis-Plus 的链式查询：

``` java
lambdaQuery()
        .like(name != null, User::getUsername, name)
        .eq(status != null, User::getStatus, status)
        .ge(minBalance != null, User::getBalance, minBalance)
        .le(maxBalance != null, User::getBalance, maxBalance)
        .list();
```

先理解每个方法的含义：

  方法     含义           SQL 条件
  -------- -------------- ---------------
  `like`   模糊匹配       `LIKE`
  `eq`     等于           `=`
  `gt`     大于           `>`
  `ge`     大于等于       `>=`
  `lt`     小于           `<`
  `le`     小于等于       `<=`
  `list`   查询多条记录   执行 `SELECT`

### 1. 条件构造器的第一个参数

以这句为例：

``` java
.like(name != null, User::getUsername, name)
```

第一个参数是条件开关：

-   条件为 `true`：拼接 `username LIKE ...`。
-   条件为 `false`：忽略这一项查询条件。

因此，可以根据前端传入的参数动态拼接 SQL，而不必写很多 `if/else`。

### 2. 举例推导最终 SQL

假设前端传入：

``` text
name=张
status=（未传）
minBalance=100
maxBalance=（未传）
```

那么：

-   `name != null` 为 `true`，添加用户名模糊查询。
-   `status != null` 为 `false`，不添加状态条件。
-   `minBalance != null` 为 `true`，添加余额下限。
-   `maxBalance != null` 为 `false`，不添加余额上限。

逻辑上相当于：

``` sql
SELECT ...
FROM user
WHERE username LIKE '%张%'
  AND balance >= 100;
```

实际 SQL 通常使用 `?` 占位符，由 MyBatis 绑定参数，而不是直接把参数拼进
SQL 字符串。

### 3. `null` 与空字符串的区别

只判断：

``` java
name != null
```

不能排除空字符串 `""`。

例如前端传入：

``` text
name=
```

此时 `name` 可能是空字符串，不是
`null`，条件仍然会生效，可能产生没有实际筛选意义的 `LIKE` 条件。

如果希望忽略 `null`、空字符串和纯空格，可以使用 Hutool 的：

``` java
StrUtil.isNotBlank(name)
```

------------------------------------------------------------------------

## 五、本次最关键的错误：为什么执行了两条 SQL？

原来的 Service 代码：

``` java
@Override
public List<UserVO> queryUsers(
        String name,
        Integer status,
        Integer minBalance,
        Integer maxBalance) {

    lambdaQuery()
            .like(name != null, User::getUsername, name)
            .eq(status != null, User::getStatus, status)
            .ge(minBalance != null, User::getBalance, minBalance)
            .le(maxBalance != null, User::getBalance, maxBalance)
            .list();

    return BeanUtil.copyToList(this.list(), UserVO.class);
}
```

问题在于：**代码调用了两次查询方法，而且第一次查询的结果没有被保存。**

### 1. 第一次查询：带条件查询

``` java
lambdaQuery()
        .like(...)
        .eq(...)
        .ge(...)
        .le(...)
        .list();
```

这里的 `.list()` 会执行数据库查询，返回符合条件的 `List<User>`。

但是代码没有接收返回值，所以查询结果被直接丢弃了。

### 2. 第二次查询：查询全部记录

``` java
this.list()
```

这里调用的是当前 Service 的 `IService.list()`
方法，它没有使用前面创建的条件构造器，因此执行的是不带查询条件的列表查询。

所以控制台可能出现：

``` sql
-- 第一次：带条件查询
SELECT id, username, password, phone, info, status, balance,
       create_time, update_time
FROM user
WHERE username LIKE ?;

-- 第二次：没有条件，查询全部数据
SELECT id, username, password, phone, info, status, balance,
       create_time, update_time
FROM user;
```

具体 SQL
的输出顺序和内容取决于实际参数及日志配置，但本次问题的根因就是两次查询调用。

### 3. 正确写法：接收第一次查询的结果

``` java
@Override
public List<UserVO> queryUsers(
        String name,
        Integer status,
        Integer minBalance,
        Integer maxBalance) {

    List<User> users = lambdaQuery()
            .like(StrUtil.isNotBlank(name), User::getUsername, name)
            .eq(status != null, User::getStatus, status)
            .ge(minBalance != null, User::getBalance, minBalance)
            .le(maxBalance != null, User::getBalance, maxBalance)
            .list();

    return BeanUtil.copyToList(users, UserVO.class);
}
```

现在执行流程是：

1.  创建查询条件。
2.  调用一次 `.list()`，执行数据库查询。
3.  将查询结果保存到 `users`。
4.  将 `List<User>` 转换成 `List<UserVO>`。
5.  返回转换后的结果。

这样只需要执行一次查询。

------------------------------------------------------------------------

## 六、必须分清：`lambdaQuery().list()` 和 `this.list()`

这两个方法名字相似，但用途不同。

### `lambdaQuery().list()`

``` java
List<User> users = lambdaQuery()
        .eq(User::getStatus, 1)
        .list();
```

它执行的是当前条件构造器中的查询条件。

逻辑上相当于：

``` sql
SELECT * FROM user WHERE status = 1;
```

### `this.list()`

``` java
List<User> users = this.list();
```

它是 `IService` 提供的查询列表方法，不带当前 `lambdaQuery()` 的条件。

逻辑上相当于：

``` sql
SELECT * FROM user;
```

### 记忆方式

-   `lambdaQuery()`：先构造查询条件。
-   `.list()`：执行当前条件构造器的列表查询。
-   `this.list()`：直接查询当前 Service 对应表的全部记录。

**注意：** `.list()`
不是单纯"获取已经查好的数据"，它本身就是执行查询的终止操作之一。不要为了转换结果又调用一次
`this.list()`。

------------------------------------------------------------------------

## 七、完整示例：从 Controller 到 Service

下面将本次知识点串起来。假设使用 Spring Boot、MyBatis-Plus，实体类为
`User`，返回对象为 `UserVO`。

### 1. 查询 DTO

``` java
@Data
public class UserQuery {
    private String name;
    private Integer status;
    private BigDecimal minBalance;
    private BigDecimal maxBalance;
}
```

金额字段建议使用 `BigDecimal`，避免使用 `float`、`double`
表示精确金额时的精度问题。这里假设实体类的 `balance` 也是 `BigDecimal`。

### 2. Controller

``` java
@RestController
@RequestMapping("/users")
@RequiredArgsConstructor
public class UserController {

    private final IUserService userService;

    @GetMapping("/list")
    public List<UserVO> queryUsers(UserQuery query) {
        return userService.queryUsers(query);
    }
}
```

请求示例：

``` http
GET /users/list?name=张&status=1&minBalance=100&maxBalance=1000
```

这里使用普通对象参数接收 URL 查询参数，没有使用 `@RequestBody`。

### 3. Service 接口

``` java
public interface IUserService extends IService<User> {

    List<UserVO> queryUsers(UserQuery query);
}
```

### 4. Service 实现类

``` java
@Service
public class UserServiceImpl
        extends ServiceImpl<UserMapper, User>
        implements IUserService {

    @Override
    public List<UserVO> queryUsers(UserQuery query) {

        List<User> users = lambdaQuery()
                .like(StrUtil.isNotBlank(query.getName()),
                        User::getUsername, query.getName())
                .eq(query.getStatus() != null,
                        User::getStatus, query.getStatus())
                .ge(query.getMinBalance() != null,
                        User::getBalance, query.getMinBalance())
                .le(query.getMaxBalance() != null,
                        User::getBalance, query.getMaxBalance())
                .list();

        return BeanUtil.copyToList(users, UserVO.class);
    }
}
```

> 示例中的 `@RequiredArgsConstructor` 来自
> Lombok，用于生成构造方法注入代码；也可以使用普通构造方法。`StrUtil` 和
> `BeanUtil` 是 Hutool 工具类，使用前需要确保项目已引入对应依赖。

------------------------------------------------------------------------

## 八、动手练习：检查自己是否真正掌握

建议先独立思考，再看答案。

### 练习 1：判断参数来源

下面的请求中，`name` 从哪里传递？

``` http
GET /users/list?name=李四
```

Controller：

``` java
@GetMapping("/list")
public List<UserVO> queryUsers(UserQuery query) {
    // ...
}
```

**答案：** `name` 来自 URL 查询参数，由 Spring MVC 绑定到 `UserQuery`
对象中，不是从请求体读取的。

### 练习 2：判断是否会读取请求体

``` java
@GetMapping("/list")
public List<UserVO> queryUsers(@RequestBody UserQuery query) {
    // ...
}
```

前端只发送：

``` http
GET /users/list?name=李四
```

**答案：** 这不是正确的常规绑定方式。`@RequestBody` 读取请求体，不会把
URL 查询参数绑定到对象中。

### 练习 3：判断执行几次查询

``` java
List<User> users = lambdaQuery()
        .eq(User::getStatus, 1)
        .list();

return BeanUtil.copyToList(users, UserVO.class);
```

**答案：** 一次。`.list()` 执行一次查询，后续 Bean 转换只在 Java
内存中处理查询结果，不会因为 `copyToList` 再查询数据库。

### 练习 4：判断最终查询条件

``` java
String name = null;
Integer status = 1;
Integer minBalance = 500;
Integer maxBalance = null;

lambdaQuery()
        .like(StrUtil.isNotBlank(name), User::getUsername, name)
        .eq(status != null, User::getStatus, status)
        .ge(minBalance != null, User::getBalance, minBalance)
        .le(maxBalance != null, User::getBalance, maxBalance)
        .list();
```

**答案：** 只添加 `status = 1` 和 `balance >= 500` 两个条件。

### 练习 5：自己修复代码

找出下面代码的问题，并改成只执行一次 SQL：

``` java
public List<UserVO> queryUsers(Integer status) {
    lambdaQuery()
            .eq(status != null, User::getStatus, status)
            .list();

    return BeanUtil.copyToList(this.list(), UserVO.class);
}
```

**参考答案：**

``` java
public List<UserVO> queryUsers(Integer status) {
    List<User> users = lambdaQuery()
            .eq(status != null, User::getStatus, status)
            .list();

    return BeanUtil.copyToList(users, UserVO.class);
}
```

------------------------------------------------------------------------

## 九、学习检查清单

学完后，尝试不看正文，逐项确认：

-   [ ] 能区分 URL 查询参数和 HTTP 请求体。
-   [ ] 知道 GET 请求可以用普通 Java 对象接收查询参数。
-   [ ] 知道 `@RequestBody` 读取请求体，而不是 URL 查询参数。
-   [ ] 能说明 `@RequestParam` 的用途。
-   [ ] 理解 Spring MVC 的数据绑定。
-   [ ] 能使用 `like`、`eq`、`ge`、`le` 实现动态查询。
-   [ ] 理解条件构造器中布尔参数的作用。
-   [ ] 能区分 `lambdaQuery().list()` 和 `this.list()`。
-   [ ] 知道 `.list()` 会执行数据库查询。
-   [ ] 能接收查询结果，并使用 `BeanUtil.copyToList()` 转换 VO。
-   [ ] 能根据 SQL 日志判断是否发生了重复查询。

## 十、最后用三句话复习

1.  **GET 查询参数**通常放在 URL 中，Spring MVC
    可以通过普通对象参数自动绑定，不需要 `@RequestBody`。
2.  **动态查询**可以使用 MyBatis-Plus
    条件构造器，根据参数是否有效决定是否拼接 SQL 条件。
3.  **查询结果要保存并复用**：`.list()`
    会执行查询；不要查询一次后丢弃结果，又调用 `this.list()`
    查询第二次。

